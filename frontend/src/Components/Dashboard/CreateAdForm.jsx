import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import Swal from "sweetalert2";
import { Loader2, XCircle, CheckCircle2, Upload } from "lucide-react";
import CATEGORY_FIELDS from "./CategoryFields";
import { Input, Textarea, Select } from "./FormControls";
import CurrencyInput from "../Common/CurrencyInput.jsx";
import { MALAWI_LOCATIONS } from "../../Data/malawiLocations";
import { getPublicCategories } from "../../services/category.service.js";

const normalizeCategoryMap = (categories = []) => {
  if (!Array.isArray(categories)) return {};

  return categories.reduce((accumulator, category) => {
    const categoryName = String(category?.name || "").trim();
    if (!categoryName) return accumulator;

    const subcategoryNames = Array.isArray(category?.subcategories)
      ? category.subcategories
          .map((subcategory) => String(subcategory?.name || "").trim())
          .filter(Boolean)
      : [];

    accumulator[categoryName] = subcategoryNames;
    return accumulator;
  }, {});
};

const CreateAdForm = ({
  step,
  uploading,
  form,
  preview,
  subcategories,
  showDelivery,
  showSalary,
  handleChange,
  handleFileChange,
  handleRemoveImage,
  handleNext,
  handleBack,
  handleSaveDraft,
  handleSubmit,
  videoFile,
  videoPreview,
  handleVideoChange,
  setVideoFile,
  setVideoPreview,

}) => {
  const [apiCategoryMap, setApiCategoryMap] = useState({});
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesLoadFailed, setCategoriesLoadFailed] = useState(false);

  const steps = ["Basic Info", "Pricing & Media", "Location & Preview"];
  const mobileAccessoriesFields = [
    {
      name: "accessoryType",
      placeholder: "Accessory Type",
      type: "select",
      options: [
        "Charger",
        "Cable",
        "Earphones",
        "Headphones",
        "Power Bank",
        "Mobile Cover",
        "Screen Protector",
        "Stand / Holder",
      ],
    },
  ];

  const agricultureSeedsFields = [
    { name: "seedType", placeholder: "Crop Name (Wheat, Rice, Maize)" },
    { name: "variety", placeholder: "Variety / Hybrid (Optional)" },
    {
      name: "quantityUnit",
      placeholder: "Unit",
      type: "select",
      options: ["Liter", "Piece", "Bag", "MT", "Kg", "Gram", "ML", "Nos", "Ton", "Packet"],
    },
    { name: "quantity", placeholder: "Quantity" },
  ];

  const agricultureFertilizersFields = [
    {
      name: "fertilizerType",
      placeholder: "Type",
      type: "select",
      options: ["Urea", "DAP", "Organic", "Compost"],
    },
    {
      name: "weightUnit",
      placeholder: "Unit",
      type: "select",
      options: ["Liter", "Piece", "Bag", "MT", "Kg", "Gram", "ML", "Nos", "Ton", "Packet"],
    },
    { name: "weight", placeholder: "Weight / Quantity" },
    {
      name: "form",
      placeholder: "Form",
      type: "select",
      options: ["Solid", "Liquid"],
    },
  ];

  const agriculturePesticidesFields = [
    {
      name: "pesticideType",
      placeholder: "Type",
      type: "select",
      options: ["Insecticide", "Herbicide", "Fungicide"],
    },
    { name: "targetCrop", placeholder: "Target Crop" },
    {
      name: "quantityUnit",
      placeholder: "Unit",
      type: "select",
      options: ["Liter", "Piece", "Bag", "MT", "Kg", "Gram", "ML", "Nos", "Ton", "Packet"],
    },
    { name: "quantity", placeholder: "Quantity" },
  ];

  const agricultureEquipmentFields = [
    { name: "toolName", placeholder: "Equipment (Plough, Sprayer, Hoe)" },
    {
      name: "condition",
      placeholder: "Condition",
      type: "select",
      options: ["New", "Used"],
    },
    
  ];

  const agricultureOtherProductsFields = [
    { name: "productType", placeholder: "Product Name" },
    {
      name: "quantityUnit",
      placeholder: "Unit",
      type: "select",
      options: ["Liter", "Piece", "Bag", "MT", "Kg", "Gram", "ML", "Nos", "Ton", "Packet"],
    },
    { name: "quantity", placeholder: "Quantity" },
  ];


  const realEstateSaleFields = [
    {
      name: "bedrooms",
      placeholder: "Bedrooms",
      type: "select",
      options: ["1", "2", "3", "4+"],
    },
    {
      name: "bathrooms",
      placeholder: "Bathrooms",
      type: "select",
      options: ["1", "2", "3", "4+"],
    },
    { name: "area", placeholder: "Area Size (sq.ft)" },
    {
      name: "furnishing",
      placeholder: "Furnishing",
      type: "select",
      options: ["Yes", "No"],
    },
    
    {
      name: "parking",
      placeholder: "Parking",
      type: "select",
      options: ["Yes", "No"],
    },
  ];
  const realEstateRentFields = [
    {
      name: "bedrooms",
      placeholder: "Bedrooms",
      type: "select",
      options: ["1", "2", "3", "4+"],
    },
    {
      name: "bathrooms",
      placeholder: "Bathrooms",
      type: "select",
      options: ["1", "2", "3", "4+"],
    },
    { name: "area", placeholder: "Area Size (sq.ft)" },
    {
      name: "furnishing",
      placeholder: "Furnishing",
      type: "select",
      options: ["Yes", "No"],
    },
    {
      name: "parking",
      placeholder: "Parking",
      type: "select",
      options: ["Yes", "No"],
    },
  ];

  
  const realEstatePlotFields = [
    { name: "plotArea", placeholder: "Plot Area" },
    {
      name: "plotType",
      placeholder: "Plot Type",
      type: "select",
      options: ["Residential", "Commercial"],
    },
    { name: "facing", placeholder: "Facing" },
   
  ];
  const realEstateRentShopFields = [
    { name: "area", placeholder: "Area Size (sq.ft)" },
    {
      name: "furnishing",
      placeholder: "Furnishing",
      type: "select",
      options: ["Furnished", "Semi", "Unfurnished"],
    },
    {
      name: "washroom",
      placeholder: "Washroom",
      type: "select",
      options: ["Yes", "No"],
    },
    {
      name: "parking",
      placeholder: "Parking",
      type: "select",
      options: ["Yes", "No"],
    },
  ];
  const realEstateSaleShopFields = [
    { name: "area", placeholder: "Area Size (sq.ft)" },
    {
      name: "furnishing",
      placeholder: "Furnishing",
      type: "select",
      options: ["Furnished", "Semi", "Unfurnished"],
    },
    {
      name: "washroom",
      placeholder: "Washroom",
      type: "select",
      options: ["Yes", "No"],
    },
    {
      name: "parking",
      placeholder: "Parking",
      type: "select",
      options: ["Yes", "No"],
    },
  ];
  const realEstatePgFields = [
    {
      name: "bedrooms",
      placeholder: "Bedrooms / Rooms",
      type: "select",
      options: ["1", "2", "3", "4+"],
    },
    {
      name: "bathrooms",
      placeholder: "Bathrooms",
      type: "select",
      options: ["1", "2", "3", "4+"],
    },
    {
      name: "furnishing",
      placeholder: "Furnishing",
      type: "select",
      options: ["Furnished", "Semi", "Unfurnished"],
    },
    {
      name: "roomType",
      placeholder: "Room Type",
      type: "select",
      options: ["Single", "Shared"],
    },
    {
      name: "parking",
      placeholder: "Parking",
      type: "select",
      options: ["Yes", "No"],
    },
  ];

  const malawiDistricts = Object.keys(MALAWI_LOCATIONS.Malawi || {});

  useEffect(() => {
    let mounted = true;

    const fetchCategories = async () => {
      try {
        setCategoriesLoading(true);
        const categories = await getPublicCategories();
        if (!mounted) return;

        const normalized = normalizeCategoryMap(categories);
        if (Object.keys(normalized).length > 0) {
          setApiCategoryMap(normalized);
          setCategoriesLoadFailed(false);
        } else {
          setApiCategoryMap({});
          setCategoriesLoadFailed(true);
        }
      } catch (error) {
        if (!mounted) return;
        setApiCategoryMap({});
        setCategoriesLoadFailed(true);
      } finally {
        if (mounted) {
          setCategoriesLoading(false);
        }
      }
    };

    fetchCategories();

    return () => {
      mounted = false;
    };
  }, []);

  const fallbackCategoryMap = useMemo(
    () =>
      Object.entries(subcategories || {}).reduce((accumulator, [name, options]) => {
        accumulator[name] = Array.isArray(options) ? options.filter(Boolean) : [];
        return accumulator;
      }, {}),
    [subcategories]
  );

  const activeCategoryMap = useMemo(() => {
    if (Object.keys(apiCategoryMap).length > 0) {
      return apiCategoryMap;
    }
    return fallbackCategoryMap;
  }, [apiCategoryMap, fallbackCategoryMap]);

  const categoryOptions = useMemo(
    () => Object.keys(activeCategoryMap),
    [activeCategoryMap]
  );

  const currentSubcategoryOptions = useMemo(() => {
    if (!form.category) return [];
    return Array.isArray(activeCategoryMap[form.category])
      ? activeCategoryMap[form.category]
      : [];
  }, [activeCategoryMap, form.category]);

  const noCategorySourceAvailable =
    !categoriesLoading &&
    categoryOptions.length === 0 &&
    Object.keys(fallbackCategoryMap).length === 0;

  return (
    <div className="flex-1 min-h-full rounded-3xl bg-[#F9FAFB] px-4 sm:px-6 md:px-10 py-8">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="max-w-5xl mx-auto"
      >
        {/* HEADER */}
        <div className="mb-10">
          <h1 className="text-3xl font-bold text-[#2E3192]">Post New Ad</h1>
          <p className="text-gray-500 mt-1">
            Create your ad in a few simple steps
          </p>
        </div>

        {/* STEPPER */}
        <div className="mb-14">
          <div className="flex items-center justify-between relative">
            <div className="absolute top-5 left-0 right-0 h-[3px] bg-gray-200 rounded-full" />
            <div
              className="absolute top-5 left-0 h-[3px] bg-[#2E3192] rounded-full transition-all duration-500"
              style={{
                width: `${((step - 1) / (steps.length - 1)) * 100}%`,
              }}
            />

            {steps.map((label, idx) => {
              const active = step === idx + 1;
              const completed = step > idx + 1;

              return (
                <div
                  key={idx}
                  className="relative z-10 flex flex-col items-center flex-1"
                >
                  <div
                    className={`w-11 h-11 flex items-center justify-center rounded-full border-2 font-semibold transition-all
                    ${
                      completed
                        ? "bg-[#2E3192] border-[#2E3192] text-white"
                        : active
                        ? "bg-white border-[#2E3192] text-[#2E3192] scale-110 shadow-md"
                        : "bg-white border-gray-300 text-gray-400"
                    }`}
                  >
                    {completed ? <CheckCircle2 size={18} /> : idx + 1}
                  </div>

                  <span
                    className={`mt-3 text-sm font-medium ${
                      active || completed
                        ? "text-[#2E3192]"
                        : "text-gray-500"
                    }`}
                  >
                    {label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* FORM */}
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-3xl border border-gray-200 shadow-xl p-6 sm:p-8 md:p-10"
        >
          <AnimatePresence mode="wait">
            {/* STEP 1 */}
            {step === 1 && (
              <motion.div
                key="step1"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="space-y-10"
              >
                <Input
                  label="Ad Title"
                  name="title"
                  value={form.title || ""}
                  onChange={handleChange}
                  placeholder="Toyota Corolla 2018 • 3 BHK House"
                />

                <Textarea
                  label="Description"
                  name="description"
                  value={form.description || ""}
                  onChange={handleChange}
                  placeholder="Describe your product or service..."
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <Select
                    label="Category"
                    name="category"
                    value={form.category || ""}
                    onChange={handleChange}
                    options={categoryOptions}
                    disabled={categoriesLoading && categoryOptions.length === 0}
                  />

                  <Select
                    label="Subcategory"
                    name="subcategory"
                    value={form.subcategory || ""}
                    onChange={handleChange}
                    options={currentSubcategoryOptions}
                    disabled={!form.category || currentSubcategoryOptions.length === 0}
                  />
                </div>

                {categoriesLoading ? (
                  <div className="flex items-center gap-2 text-sm text-gray-500">
                    <Loader2 className="h-4 w-4 animate-spin text-[#2E3192]" />
                    Loading categories...
                  </div>
                ) : null}

                {!categoriesLoading && categoriesLoadFailed && categoryOptions.length > 0 ? (
                  <p className="text-sm text-amber-700">
                    Live categories are temporarily unavailable. Using saved category options.
                  </p>
                ) : null}

                {!categoriesLoading && form.category && currentSubcategoryOptions.length === 0 ? (
                  <p className="text-sm text-gray-500">
                    This category currently has no active subcategories.
                  </p>
                ) : null}

                {noCategorySourceAvailable ? (
                  <p className="text-sm text-red-600">
                    Categories are unavailable right now. Please try again shortly.
                  </p>
                ) : null}

                {Array.isArray(CATEGORY_FIELDS[form.category]) &&
                  !(
                    form.category === "Vehicles" &&
                    (form.subcategory?.toLowerCase().includes("spare parts") ||
                      form.subcategory?.toLowerCase().includes("accessories"))
                  ) &&
                  !(
                    form.category === "Mobiles" &&
                    form.subcategory?.toLowerCase().includes("accessories")
                  ) &&
                  form.category !== "Agriculture" &&
                  form.category !== "Real Estate" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                    {CATEGORY_FIELDS[form.category].map((f) =>
                      f.type === "select" ? (
                        <Select
                          key={f.name}
                          label={f.placeholder}
                          name={f.name}
                          value={form[f.name] || ""}
                          onChange={handleChange}
                          options={f.options}
                        />
                      ) : (
                        <Input
                          key={f.name}
                          name={f.name}
                          value={form[f.name] || ""}
                          onChange={handleChange}
                          placeholder={f.placeholder}
                          type={f.type}
                        />
                      )
                    )}
                  </div>
                )}

                {form.category === "Agriculture" &&
                  form.subcategory === "Seeds" && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                      {agricultureSeedsFields.map((f) =>
                        f.type === "select" ? (
                          <Select
                            key={f.name}
                            label={f.placeholder}
                            name={f.name}
                            value={form[f.name] || ""}
                            onChange={handleChange}
                            options={f.options}
                          />
                        ) : (
                          <Input
                            key={f.name}
                            name={f.name}
                            value={form[f.name] || ""}
                            onChange={handleChange}
                            placeholder={f.placeholder}
                            type={f.type}
                          />
                        )
                      )}
                    </div>
                  )}

                {form.category === "Agriculture" &&
                  form.subcategory === "Fertilizers" && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                      {agricultureFertilizersFields.map((f) =>
                        f.type === "select" ? (
                          <Select
                            key={f.name}
                            label={f.placeholder}
                            name={f.name}
                            value={form[f.name] || ""}
                            onChange={handleChange}
                            options={f.options}
                          />
                        ) : (
                          <Input
                            key={f.name}
                            name={f.name}
                            value={form[f.name] || ""}
                            onChange={handleChange}
                            placeholder={f.placeholder}
                            type={f.type}
                          />
                        )
                      )}
                    </div>
                  )}

                {form.category === "Agriculture" &&
                  form.subcategory === "Pesticides" && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                      {agriculturePesticidesFields.map((f) =>
                        f.type === "select" ? (
                          <Select
                            key={f.name}
                            label={f.placeholder}
                            name={f.name}
                            value={form[f.name] || ""}
                            onChange={handleChange}
                            options={f.options}
                          />
                        ) : (
                          <Input
                            key={f.name}
                            name={f.name}
                            value={form[f.name] || ""}
                            onChange={handleChange}
                            placeholder={f.placeholder}
                            type={f.type}
                          />
                        )
                      )}
                    </div>
                  )}

                {form.category === "Agriculture" &&
                  form.subcategory === "Equipment" && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                      {agricultureEquipmentFields.map((f) =>
                        f.type === "select" ? (
                          <Select
                            key={f.name}
                            label={f.placeholder}
                            name={f.name}
                            value={form[f.name] || ""}
                            onChange={handleChange}
                            options={f.options}
                          />
                        ) : (
                          <Input
                            key={f.name}
                            name={f.name}
                            value={form[f.name] || ""}
                            onChange={handleChange}
                            placeholder={f.placeholder}
                            type={f.type}
                          />
                        )
                      )}
                    </div>
                  )}

                {form.category === "Agriculture" &&
                  form.subcategory === "Other Products" && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                      {agricultureOtherProductsFields.map((f) =>
                        f.type === "select" ? (
                          <Select
                            key={f.name}
                            label={f.placeholder}
                            name={f.name}
                            value={form[f.name] || ""}
                            onChange={handleChange}
                            options={f.options}
                          />
                        ) : (
                          <Input
                            key={f.name}
                            name={f.name}
                            value={form[f.name] || ""}
                            onChange={handleChange}
                            placeholder={f.placeholder}
                            type={f.type}
                          />
                        )
                      )}
                    </div>
                  )}

                {form.category === "Real Estate" &&
                  form.subcategory === "For Sale: Houses & Apartments" && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                      {realEstateSaleFields.map((f) =>
                        f.type === "select" ? (
                          <Select
                            key={f.name}
                            label={f.placeholder}
                            name={f.name}
                            value={form[f.name] || ""}
                            onChange={handleChange}
                            options={f.options}
                          />
                        ) : (
                          <Input
                            key={f.name}
                            name={f.name}
                            value={form[f.name] || ""}
                            onChange={handleChange}
                            placeholder={f.placeholder}
                            type={f.type}
                          />
                        )
                      )}
                    </div>
                  )}

                {form.category === "Real Estate" &&
                  form.subcategory === "For Rent: Houses & Apartments" && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                      {realEstateRentFields.map((f) =>
                        f.type === "select" ? (
                          <Select
                            key={f.name}
                            label={f.placeholder}
                            name={f.name}
                            value={form[f.name] || ""}
                            onChange={handleChange}
                            options={f.options}
                          />
                        ) : (
                          <Input
                            key={f.name}
                            name={f.name}
                            value={form[f.name] || ""}
                            onChange={handleChange}
                            placeholder={f.placeholder}
                            type={f.type}
                          />
                        )
                      )}
                    </div>
                  )}

                {form.category === "Real Estate" &&
                  form.subcategory === "Lands & Plots" && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                      {realEstatePlotFields.map((f) =>
                        f.type === "select" ? (
                          <Select
                            key={f.name}
                            label={f.placeholder}
                            name={f.name}
                            value={form[f.name] || ""}
                            onChange={handleChange}
                            options={f.options}
                          />
                        ) : (
                          <Input
                            key={f.name}
                            name={f.name}
                            value={form[f.name] || ""}
                            onChange={handleChange}
                            placeholder={f.placeholder}
                            type={f.type}
                          />
                        )
                      )}
                    </div>
                  )}

                {form.category === "Real Estate" &&
                  form.subcategory === "For Rent: Shops & Offices" && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                      {realEstateRentShopFields.map((f) =>
                        f.type === "select" ? (
                          <Select
                            key={f.name}
                            label={f.placeholder}
                            name={f.name}
                            value={form[f.name] || ""}
                            onChange={handleChange}
                            options={f.options}
                          />
                        ) : (
                          <Input
                            key={f.name}
                            name={f.name}
                            value={form[f.name] || ""}
                            onChange={handleChange}
                            placeholder={f.placeholder}
                            type={f.type}
                          />
                        )
                      )}
                    </div>
                  )}

                {form.category === "Real Estate" &&
                  form.subcategory === "For Sale: Shops & Offices" && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                      {realEstateSaleShopFields.map((f) =>
                        f.type === "select" ? (
                          <Select
                            key={f.name}
                            label={f.placeholder}
                            name={f.name}
                            value={form[f.name] || ""}
                            onChange={handleChange}
                            options={f.options}
                          />
                        ) : (
                          <Input
                            key={f.name}
                            name={f.name}
                            value={form[f.name] || ""}
                            onChange={handleChange}
                            placeholder={f.placeholder}
                            type={f.type}
                          />
                        )
                      )}
                    </div>
                  )}

                {form.category === "Real Estate" &&
                  form.subcategory === "PG & Guest Houses" && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                      {realEstatePgFields.map((f) =>
                        f.type === "select" ? (
                          <Select
                            key={f.name}
                            label={f.placeholder}
                            name={f.name}
                            value={form[f.name] || ""}
                            onChange={handleChange}
                            options={f.options}
                          />
                        ) : (
                          <Input
                            key={f.name}
                            name={f.name}
                            value={form[f.name] || ""}
                            onChange={handleChange}
                            placeholder={f.placeholder}
                            type={f.type}
                          />
                        )
                      )}
                    </div>
                  )}

                {form.category === "Mobiles" &&
                  form.subcategory?.toLowerCase().includes("accessories") && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                      {mobileAccessoriesFields.map((f) => (
                        <Select
                          key={f.name}
                          label={f.placeholder}
                          name={f.name}
                          value={form[f.name] || ""}
                          onChange={handleChange}
                          options={f.options}
                        />
                      ))}
                    </div>
                  )}

                {!["Jobs",  "Services", "Agriculture" ,"Livestock" , "realestate" , "real estate"].includes(form.category) && (
                  <div className="flex gap-10 pt-4">
                    {["New", "Used"].map((c) => (
                      <label key={c} className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="condition"
                          value={c}
                          checked={form.condition === c}
                          onChange={handleChange}
                          className="accent-[#2E3192]"
                        />
                        {c}
                      </label>
                    ))}
                  </div>
                )}
              </motion.div>
            )}

            {/* STEP 2 */}
            {step === 2 && (
  <motion.div key="step2" className="space-y-8">
    {!showSalary && form.category !== "Services" && (
      <div className="grid sm:grid-cols-2 gap-6">
        {/* PRICE INPUT */}
        <div className="flex flex-col gap-2">
          <CurrencyInput
            name="price"
            value={form.price ?? ""}
            onChange={handleChange}
            placeholder="Price (MK)"
            className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3 outline-none transition focus:border-[#2E3192] focus:ring-2 focus:ring-[#2E3192]/10"
          />

          {/* ✅ NEGOTIABLE CHECKBOX */}
          <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
            <input
              type="checkbox"
              name="negotiable"
              checked={form.negotiable || false}
              onChange={handleChange}
              className="w-4 h-4 accent-[#2E3192]"
            />
            Price is negotiable
          </label>
        </div>
      </div>
    )}

    <div className="grid gap-6 lg:grid-cols-2">
      {/* IMAGE UPLOAD */}
      <div className="border-2 border-dashed border-[#2E3192] rounded-2xl p-10 text-center bg-[#F8FAFC] min-h-[220px] flex flex-col items-center justify-center">
        <Upload size={32} className="mx-auto text-[#2E3192]" />
        <p className="mt-3 text-sm text-gray-600">
          {preview.length >= 5
            ? "Images done — you can not upload more."
            : preview.length > 0
            ? `You can upload ${5 - preview.length} more image${5 - preview.length === 1 ? "" : "s"}.`
            : "You can upload up to 5 images."}
        </p>
        <input
          type="file"
          multiple
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
          id="imageUpload"
          disabled={preview.length >= 5}
        />
        <label
          htmlFor="imageUpload"
          className={`inline-flex items-center justify-center mt-4 px-7 py-2.5 text-sm font-semibold rounded-xl shadow-sm ${
            preview.length >= 5
              ? "bg-gray-300 text-gray-500 cursor-not-allowed"
              : "bg-[#2E3192] text-white cursor-pointer"
          }`}
        >
          Choose Images
        </label>
      </div>

      {/* VIDEO UPLOAD (OPTIONAL, MAX 30 SEC) */}
      <div className="border-2 border-dashed border-[#2E3192] rounded-2xl p-10 text-center bg-[#F8FAFC] min-h-[220px] flex flex-col items-center justify-center">
        <p className="text-sm font-medium text-gray-700 mb-3">
          {videoPreview
            ? "Video uploaded — you can not upload more."
            : "Upload Video (Optional - Max 30 sec)"}
        </p>

        {!videoPreview && (
          <>
            <input
              type="file"
              accept="video/*"
              onChange={handleVideoChange}
              className="hidden"
              id="videoUpload"
            />

            <label
              htmlFor="videoUpload"
              className="inline-flex items-center justify-center gap-2 px-7 py-2.5 text-sm font-semibold bg-[#2E3192] text-white rounded-xl cursor-pointer shadow-sm"
            >
              <Upload size={18} />
              Choose Video
            </label>
          </>
        )}
      </div>
    </div>

    {/* IMAGE + VIDEO PREVIEW */}
    {(preview.length > 0 || videoPreview) && (
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        {videoPreview && (
          <div className="relative rounded-xl overflow-hidden border bg-black/5 aspect-square">
            <video
              src={videoPreview}
              controls
              className="w-full h-full object-cover"
            />
            <button
              type="button"
              onClick={() => {
                setVideoFile(null);
                setVideoPreview(null);
                Swal.fire({
                  toast: true,
                  position: "top-end",
                  icon: "success",
                  title: "Video removed",
                  showConfirmButton: false,
                  timer: 1500,
                  timerProgressBar: true,
                });
              }}
              className="absolute top-2 right-2 bg-red-500 text-white p-1 rounded-full"
            >
              <XCircle size={16} />
            </button>
          </div>
        )}

        {preview.map((url, i) => (
          <div key={i} className="relative rounded-xl overflow-hidden border aspect-square">
            <img
              src={url}
              alt=""
              className="w-full h-full object-cover"
            />
            <button
              type="button"
              onClick={() => handleRemoveImage(i)}
              className="absolute top-2 right-2 bg-red-500 text-white p-1 rounded-full"
            >
              <XCircle size={16} />
            </button>
          </div>
        ))}
      </div>
    )}
  </motion.div>
)}

            {/* STEP 3 */}
            {step === 3 && (
              <motion.div key="step3" className="space-y-8">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:items-end">
                  <Select
                    label="District"
                    name="state"
                    value={form.state || ""}
                    onChange={handleChange}
                    options={malawiDistricts}
                  />
                  <Input
                    name="city"
                    value={form.city}
                    onChange={handleChange}
                    placeholder="City / Town"
                  />
                  <Input
                    name="location"
                    value={form.location}
                    onChange={handleChange}
                    placeholder="Full Location"
                  />
                </div>

                {showDelivery && (
                  <label className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      name="deliveryAvailable"
                      checked={form.deliveryAvailable}
                      onChange={handleChange}
                      className="accent-[#2E3192]"
                    />
                    Delivery Available
                  </label>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {/* ACTIONS */}

          <div className="mt-12 flex flex-col gap-3 border-t border-gray-100 pt-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              {step > 1 && (
                <button
                  type="button"
                  onClick={handleBack}
                  className="rounded-xl border border-gray-200 px-6 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-50"
                >
                  Back
                </button>
              )}
              <button
                type="button"
                onClick={handleSaveDraft}
                className="rounded-xl border border-[#2E3192]/20 bg-[#EEF1FF] px-6 py-2.5 text-sm font-semibold text-[#2E3192] transition hover:bg-[#E0E7FF]"
              >
                Save Draft
              </button>
            </div>

            {step < 3 ? (
              <button
                type="button"
                onClick={handleNext}
                className="rounded-xl bg-[#2E3192] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#242776] sm:ml-auto"
              >
                Next
              </button>
            ) : (
              <button
                type="submit"
                disabled={uploading}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2E3192] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#242776] disabled:opacity-70 sm:ml-auto"
              >
                {uploading && <Loader2 className="animate-spin" size={18} />}
                Publish Ad
              </button>
            )}
          </div>
        </form>
      </motion.div>
    </div>
  );
};

export default CreateAdForm;
