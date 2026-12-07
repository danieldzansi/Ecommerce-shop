import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link, useParams } from "react-router-dom";
import { FiArrowLeft, FiCheckCircle, FiEdit3, FiImage, FiSave, FiTag, FiTrash2, FiUpload, FiX } from "react-icons/fi";
import { toast } from "react-toastify";
import { backendUrl, Currency } from "../config";

const money = (value) =>
  `${Currency}${Number(value || 0).toLocaleString("en-GH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const isOnSale = (product) => {
  const price = Number(product?.price || 0);
  const compareAtPrice = Number(product?.compareAtPrice || 0);

  return (product?.onSale || compareAtPrice > price) && compareAtPrice > price;
};

const productCategoryGroups = [
  {
    name: "Men",
    subCategories: ["Bags", "Watches", "Shoes", "Accessories"],
  },
  {
    name: "Women",
    subCategories: ["Bags", "Crossbody Bags", "Tote Bags", "Top Handle Bags", "Clutches", "Shoes", "Watches", "Accessories"],
  },
  {
    name: "Home Aromatics",
    subCategories: ["Candles", "Diffusers", "Room Sprays"],
  },
  {
    name: "Perfumes",
    subCategories: ["Perfumes"],
  },
  {
    name: "Gift Sets",
    subCategories: ["Gift Sets"],
  },
];

const isDeadImage = (url) => typeof url === "string" && url.includes("res.cloudinary.com");

const DeadImageBadge = () => (
  <span className="absolute left-3 top-3 rounded-[8px] bg-rose-600 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-white shadow-sm">
    Missing – replace
  </span>
);

const ProductDetails = ({ token }) => {
  const { id } = useParams();
  const [product, setProduct] = useState(null);
  const [draft, setDraft] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [newImages, setNewImages] = useState([false, false, false, false]);
  // New colour images to upload, keyed by variant index: { 0: [File, File], 2: [File] }
  const [newVariantImages, setNewVariantImages] = useState({});

  useEffect(() => {
    const loadProduct = async () => {
      setLoading(true);
      setError("");

      try {
        const response = await axios.get(`${backendUrl}/api/product/single/${id}`);
        if (!response.data?.success) {
          throw new Error(response.data?.message || "Product not found");
        }
        setProduct(response.data.product);
        setDraft(response.data.product);
      } catch (err) {
        setError(err.response?.data?.message || err.message || "Unable to load product");
      } finally {
        setLoading(false);
      }
    };

    if (id) loadProduct();
  }, [id]);

  const updateDraft = (field, value) => {
    setDraft((current) => ({ ...current, [field]: value }));
  };

  const removeExistingImage = (imageUrl) => {
    setDraft((current) => ({
      ...current,
      image: (current.image || []).filter((image) => image !== imageUrl),
    }));
  };

  const removeVariantImage = (variantIndex, imageUrl) => {
    setDraft((current) => ({
      ...current,
      variants: (current.variants || []).map((variant, index) =>
        index === variantIndex
          ? { ...variant, images: (variant.images || []).filter((image) => image !== imageUrl) }
          : variant
      ),
    }));
  };

  const addVariantImages = (variantIndex, fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;
    setNewVariantImages((current) => ({
      ...current,
      [variantIndex]: [...(current[variantIndex] || []), ...files],
    }));
  };

  const removeNewVariantImage = (variantIndex, fileIndex) => {
    setNewVariantImages((current) => ({
      ...current,
      [variantIndex]: (current[variantIndex] || []).filter((_, index) => index !== fileIndex),
    }));
  };

  const updateNewImage = (index, file) => {
    setNewImages((current) => current.map((image, imageIndex) => (imageIndex === index ? file : image)));
  };

  const handleCategoryChange = (value) => {
    const nextCategory = productCategoryGroups.find((item) => item.name === value) || productCategoryGroups[0];
    setDraft((current) => ({
      ...current,
      category: nextCategory.name,
      subCategory: nextCategory.subCategories[0],
    }));
  };

  const saveProduct = async () => {
    try {
      const retainedImages = Array.isArray(draft.image) ? draft.image.filter(Boolean) : [];
      const imagesToUpload = newImages.filter(Boolean);

      if (retainedImages.length === 0 && imagesToUpload.length === 0) {
        toast.error("Please keep or upload at least one product image");
        return;
      }

      setSaving(true);
      const formData = new FormData();
      formData.append("name", draft.name || "");
      formData.append("description", draft.description || "");
      formData.append("category", draft.category || "");
      formData.append("subCategory", draft.subCategory || "");
      formData.append("price", draft.price || "");
      formData.append("compareAtPrice", draft.compareAtPrice || "");
      formData.append("onSale", Boolean(draft.onSale));
      formData.append("bestseller", Boolean(draft.bestseller));
      formData.append("sizes", JSON.stringify(Array.isArray(draft.sizes) ? draft.sizes : []));
      formData.append("variants", JSON.stringify(Array.isArray(draft.variants) ? draft.variants : []));
      formData.append("image", JSON.stringify(retainedImages));
      imagesToUpload.forEach((image, index) => {
        formData.append(`image${index + 1}`, image);
      });
      Object.entries(newVariantImages).forEach(([variantIndex, files]) => {
        files.forEach((file, fileIndex) => {
          formData.append(`variant_${variantIndex}_image_${fileIndex + 1}`, file);
        });
      });

      const response = await axios.put(
        `${backendUrl}/api/product/update/${id}`,
        formData,
        {
          headers: {
            "Content-Type": "multipart/form-data",
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!response.data?.success) {
        throw new Error(response.data?.message || "Unable to update product");
      }

      setProduct(response.data.product);
      setDraft(response.data.product);
      setNewImages([false, false, false, false]);
      setNewVariantImages({});
      setEditing(false);
      toast.success("Product updated");
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || "Unable to update product");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="grid min-h-[55vh] place-items-center text-slate-500">
        Loading product details...
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-[8px] border border-rose-200 bg-rose-50 p-5 text-rose-700">
        {error}
      </div>
    );
  }

  const activeProduct = editing && draft ? draft : product;
  const productIsOnSale = isOnSale(activeProduct);
  const selectedCategory = productCategoryGroups.find((item) => item.name === draft?.category) || productCategoryGroups[0];

  return (
    <section className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/list"
          className="inline-flex w-fit items-center gap-2 rounded-[8px] border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-700 shadow-sm hover:text-[#5A0019]"
        >
          <FiArrowLeft />
          Back to products
        </Link>
        <button
          type="button"
          onClick={() => {
            setDraft(product);
            setNewImages([false, false, false, false]);
            setNewVariantImages({});
            setEditing((value) => !value);
          }}
          className="inline-flex items-center gap-2 rounded-[8px] bg-[#5A0019] px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-[#720022]"
        >
          {editing ? <FiX /> : <FiEdit3 />}
          {editing ? "Cancel edit" : "Edit product"}
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="rounded-[8px] border border-slate-200 bg-white p-4 shadow-sm">
          <div className="rounded-[8px] bg-white ring-1 ring-slate-100">
            <img
              src={activeProduct.image?.[0]}
              alt={activeProduct.name}
              className="aspect-square w-full rounded-[8px] object-contain"
            />
          </div>
          <div className="mt-4 grid grid-cols-4 gap-2">
            {(activeProduct.image || []).map((image) => (
              <img
                key={image}
                src={image}
                alt=""
                className="aspect-square rounded-[8px] object-cover ring-1 ring-slate-200"
              />
            ))}
          </div>
        </div>

        <div className="rounded-[8px] border border-slate-200 bg-white p-6 shadow-sm">
          {editing ? (
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.35em] text-slate-400">
                Edit Product
              </p>
              <div className="mt-5 grid gap-4">
                <div>
                  <p className="mb-2 text-sm font-semibold text-slate-700">Product name</p>
                  <input
                    value={draft.name || ""}
                    onChange={(e) => updateDraft("name", e.target.value)}
                    className="w-full rounded-[8px] border border-slate-200 px-4 py-3 outline-none focus:border-[#5A0019]/50"
                  />
                </div>
                <div>
                  <p className="mb-2 text-sm font-semibold text-slate-700">Description</p>
                  <textarea
                    value={draft.description || ""}
                    onChange={(e) => updateDraft("description", e.target.value)}
                    className="min-h-28 w-full rounded-[8px] border border-slate-200 px-4 py-3 outline-none focus:border-[#5A0019]/50"
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <p className="mb-2 text-sm font-semibold text-slate-700">Category</p>
                    <select
                      value={draft.category || ""}
                      onChange={(e) => handleCategoryChange(e.target.value)}
                      className="w-full rounded-[8px] border border-slate-200 px-4 py-3 outline-none focus:border-[#5A0019]/50"
                    >
                      {productCategoryGroups.map((item) => (
                        <option key={item.name} value={item.name}>{item.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <p className="mb-2 text-sm font-semibold text-slate-700">Sub category</p>
                    <select
                      value={draft.subCategory || ""}
                      onChange={(e) => updateDraft("subCategory", e.target.value)}
                      className="w-full rounded-[8px] border border-slate-200 px-4 py-3 outline-none focus:border-[#5A0019]/50"
                    >
                      {selectedCategory.subCategories.map((item) => (
                        <option key={item} value={item}>{item}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <p className="mb-2 text-sm font-semibold text-slate-700">Current price</p>
                    <input
                      value={draft.price || ""}
                      onChange={(e) => updateDraft("price", e.target.value)}
                      type="number"
                      min="0"
                      className="w-full rounded-[8px] border border-slate-200 px-4 py-3 outline-none focus:border-[#5A0019]/50"
                    />
                  </div>
                  <div>
                    <p className="mb-2 text-sm font-semibold text-slate-700">Original price</p>
                    <input
                      value={draft.compareAtPrice || ""}
                      onChange={(e) => updateDraft("compareAtPrice", e.target.value)}
                      type="number"
                      min="0"
                      className="w-full rounded-[8px] border border-slate-200 px-4 py-3 outline-none focus:border-[#5A0019]/50"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-5">
                  <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={Boolean(draft.onSale)}
                      onChange={(e) => updateDraft("onSale", e.target.checked)}
                    />
                    On sale
                  </label>
                  <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={Boolean(draft.bestseller)}
                      onChange={(e) => updateDraft("bestseller", e.target.checked)}
                    />
                    Bestseller
                  </label>
                </div>
                <div>
                  <p className="mb-2 text-sm font-semibold text-slate-700">Product images</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {(draft.image || []).map((image) => (
                      <div key={image} className="relative rounded-[8px] border border-slate-200 bg-slate-50 p-2">
                        <img
                          src={image}
                          alt=""
                          className="aspect-square w-full rounded-[6px] object-cover"
                        />
                        {isDeadImage(image) && <DeadImageBadge />}
                        <button
                          type="button"
                          onClick={() => removeExistingImage(image)}
                          className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-[8px] bg-white px-2 py-1 text-xs font-bold text-rose-700 shadow-sm hover:bg-rose-50"
                        >
                          <FiTrash2 />
                          Remove
                        </button>
                      </div>
                    ))}
                    {newImages.map((image, index) => (
                      <label
                        key={index}
                        className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-3 rounded-[8px] border border-dashed border-slate-300 bg-slate-50 p-4 text-center text-sm font-semibold text-slate-500 hover:border-[#5A0019]/50 hover:text-[#5A0019]"
                      >
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => updateNewImage(index, e.target.files?.[0] || false)}
                        />
                        {image ? (
                          <>
                            <img
                              src={URL.createObjectURL(image)}
                              alt=""
                              className="h-full w-full rounded-[6px] object-cover"
                            />
                            <span>{image.name}</span>
                          </>
                        ) : (
                          <>
                            <FiUpload className="h-6 w-6" />
                            <span>Add image</span>
                          </>
                        )}
                      </label>
                    ))}
                  </div>
                </div>
                {(draft.variants || []).length > 0 && (
                  <div>
                    <p className="mb-2 text-sm font-semibold text-slate-700">Colour images</p>
                    <div className="grid gap-4">
                      {draft.variants.map((variant, variantIndex) => (
                        <div
                          key={`${variant.colorName}-${variantIndex}`}
                          className="rounded-[8px] border border-slate-200 p-3"
                        >
                          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-700">
                            <span
                              className="h-4 w-4 rounded-full border border-slate-300"
                              style={{ backgroundColor: variant.colorValue || "#ffffff" }}
                            />
                            {variant.colorName || "Colour"}
                          </div>
                          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                            {(variant.images || []).map((image) => (
                              <div key={image} className="relative rounded-[8px] border border-slate-200 bg-slate-50 p-2">
                                <img src={image} alt="" className="aspect-square w-full rounded-[6px] object-cover" />
                                {isDeadImage(image) && <DeadImageBadge />}
                                <button
                                  type="button"
                                  onClick={() => removeVariantImage(variantIndex, image)}
                                  className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-[8px] bg-white px-2 py-1 text-xs font-bold text-rose-700 shadow-sm hover:bg-rose-50"
                                >
                                  <FiTrash2 />
                                </button>
                              </div>
                            ))}
                            {(newVariantImages[variantIndex] || []).map((file, fileIndex) => (
                              <div key={`${file.name}-${fileIndex}`} className="relative rounded-[8px] border border-emerald-200 bg-emerald-50 p-2">
                                <img src={URL.createObjectURL(file)} alt="" className="aspect-square w-full rounded-[6px] object-cover" />
                                <button
                                  type="button"
                                  onClick={() => removeNewVariantImage(variantIndex, fileIndex)}
                                  className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-[8px] bg-white px-2 py-1 text-xs font-bold text-rose-700 shadow-sm hover:bg-rose-50"
                                >
                                  <FiX />
                                </button>
                              </div>
                            ))}
                            <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-2 rounded-[8px] border border-dashed border-slate-300 bg-slate-50 p-3 text-center text-xs font-semibold text-slate-500 hover:border-[#5A0019]/50 hover:text-[#5A0019]">
                              <input
                                type="file"
                                accept="image/*"
                                multiple
                                className="hidden"
                                onChange={(e) => {
                                  addVariantImages(variantIndex, e.target.files);
                                  e.target.value = "";
                                }}
                              />
                              <FiUpload className="h-5 w-5" />
                              <span>Add colour images</span>
                            </label>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                <button
                  type="button"
                  onClick={saveProduct}
                  disabled={saving}
                  className="inline-flex w-fit items-center gap-2 rounded-[8px] bg-[#5A0019] px-5 py-3 text-sm font-bold text-white hover:bg-[#720022] disabled:opacity-60"
                >
                  <FiSave />
                  {saving ? "Saving..." : "Save changes"}
                </button>
              </div>
            </div>
          ) : (
            <>
              <p className="text-xs font-bold uppercase tracking-[0.35em] text-slate-400">
                Product Details
              </p>
              <h1 className="mt-3 text-3xl font-bold text-slate-950">{activeProduct.name}</h1>
              <p className="mt-3 text-sm leading-6 text-slate-600">{activeProduct.description}</p>
            </>
          )}

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <div className="rounded-[8px] border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-500">
                <FiTag className="text-[#5A0019]" />
                Price
              </div>
              <p className="mt-3 text-2xl font-bold text-slate-950">{money(activeProduct.price)}</p>
              {productIsOnSale && (
                <p className="mt-1 text-sm font-semibold text-rose-600">
                  Sale from <span className="line-through">{money(activeProduct.compareAtPrice)}</span>
                </p>
              )}
            </div>
            <div className="rounded-[8px] border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-500">
                <FiImage className="text-[#5A0019]" />
                Images
              </div>
              <p className="mt-3 text-2xl font-bold text-slate-950">
                {(activeProduct.image || []).length}
              </p>
            </div>
          </div>

          <div className="mt-6 grid gap-3 text-sm">
            <div className="flex justify-between border-b border-slate-100 pb-3">
              <span className="text-slate-500">Category</span>
              <span className="font-bold text-slate-950">{activeProduct.category}</span>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-3">
              <span className="text-slate-500">Sub category</span>
              <span className="font-bold text-slate-950">{activeProduct.subCategory}</span>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-3">
              <span className="text-slate-500">Sizes</span>
              <span className="font-bold text-slate-950">
                {(activeProduct.sizes || []).join(", ") || "None"}
              </span>
            </div>
            <div className="border-b border-slate-100 pb-3">
              <div className="mb-2 flex justify-between">
                <span className="text-slate-500">Colours</span>
                <span className="font-bold text-slate-950">
                  {(activeProduct.variants || []).length || "None"}
                </span>
              </div>
              {(activeProduct.variants || []).length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {activeProduct.variants.map((variant, index) => (
                    <span
                      key={`${variant.colorName}-${index}`}
                      className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-bold text-slate-700"
                    >
                      <span
                        className="h-3 w-3 rounded-full border border-black/10"
                        style={{ backgroundColor: variant.colorValue || "#ffffff" }}
                      />
                      {variant.colorName || "Colour"}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Bestseller</span>
              <span className="inline-flex items-center gap-2 font-bold text-slate-950">
                {activeProduct.bestseller ? (
                  <>
                    <FiCheckCircle className="text-emerald-600" />
                    Yes
                  </>
                ) : (
                  "No"
                )}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">On sale</span>
              <span className="inline-flex items-center gap-2 font-bold text-slate-950">
                {productIsOnSale ? (
                  <>
                    <FiCheckCircle className="text-emerald-600" />
                    Yes
                  </>
                ) : (
                  "No"
                )}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default ProductDetails;
