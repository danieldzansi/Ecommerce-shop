// The Cloudinary account was taken down, so every res.cloudinary.com link in the
// products table is dead. This lists the affected products and, with --apply,
// strips those links so the storefront stops showing broken images.
// Re-upload the photos afterwards from the admin panel (Products → product → Edit).
//
//   npm run report-dead-images                # list only, changes nothing
//   npm run report-dead-images -- --apply     # remove the dead links
import "dotenv/config";
import { eq } from "drizzle-orm";
import { db, pool } from "../db/index.js";
import { products } from "../models/productModel.js";

const APPLY = process.argv.includes("--apply");
const isDead = (url) => typeof url === "string" && url.includes("res.cloudinary.com");
const keep = (list) => (Array.isArray(list) ? list.filter((url) => url && !isDead(url)) : []);

const main = async () => {
  const rows = await db.select().from(products);
  let affected = 0;
  let deadLinks = 0;

  for (const product of rows) {
    const variants = Array.isArray(product.variants) ? product.variants : [];
    const deadMain = (product.image || []).filter(isDead).length;
    const deadVariant = variants.reduce((n, v) => n + (v.images || []).filter(isDead).length, 0);
    if (deadMain + deadVariant === 0) continue;

    affected++;
    deadLinks += deadMain + deadVariant;
    const image = keep(product.image);
    const colours = variants.filter((v) => (v.images || []).some(isDead)).map((v) => v.colorName || "unnamed");
    console.log(
      `- ${product.name} (${product.id}): ${deadMain} main, ${deadVariant} colour image(s) dead` +
        (colours.length ? ` [colours: ${colours.join(", ")}]` : "") +
        (image.length === 0 ? "  <- NO working main image left" : "")
    );

    if (APPLY) {
      const nextVariants = variants.map((v) => ({ ...v, images: keep(v.images) }));
      await db.update(products).set({ image, variants: nextVariants }).where(eq(products.id, product.id));
    }
  }

  console.log(
    `\n${affected} of ${rows.length} product(s) have ${deadLinks} dead Cloudinary link(s).` +
      (APPLY ? " Dead links removed." : affected ? " Run with --apply to remove them." : "")
  );
};

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
