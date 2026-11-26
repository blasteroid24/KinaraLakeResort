import { site } from "@/data/site";

/** schema.org Resort built from site.ts. Fictional reviews are deliberately NOT included. */
export function resortJsonLd() {
  const prices = site.rooms.map((r) => r.pricePerNight);
  return {
    "@context": "https://schema.org",
    "@type": "Resort",
    name: site.fullName,
    description: site.description,
    slogan: site.tagline,
    url: site.url,
    telephone: site.contact.phone,
    email: site.contact.email,
    address: {
      "@type": "PostalAddress",
      streetAddress: site.contact.address,
      addressRegion: site.contact.region,
      addressCountry: site.contact.country,
    },
    checkinTime: "14:00",
    checkoutTime: "11:00",
    priceRange: `₹${Math.min(...prices).toLocaleString("en-IN")} – ₹${Math.max(...prices).toLocaleString("en-IN")}`,
    currenciesAccepted: site.currency,
    amenityFeature: ["Infinity pool", "Spa", "Restaurant", "Private jetty", "Lakeside villas"].map((name) => ({
      "@type": "LocationFeatureSpecification",
      name,
      value: true,
    })),
    containsPlace: site.rooms.map((r) => ({
      "@type": "HotelRoom",
      name: r.name,
      description: r.description,
      bed: r.bed,
      occupancy: { "@type": "QuantitativeValue", maxValue: r.maxGuests },
      floorSize: { "@type": "QuantitativeValue", value: r.sizeSqm, unitCode: "MTK" },
    })),
  };
}
