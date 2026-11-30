import "dotenv/config";
import { initializeApp } from "firebase/app";
import { getFirestore, doc, setDoc } from "firebase/firestore";

const firebaseConfig = {
  apiKey: process.env.FIREBASE_API_KEY,
  authDomain: process.env.FIREBASE_AUTH_DOMAIN,
  projectId: process.env.FIREBASE_PROJECT_ID,
  storageBucket: process.env.FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.FIREBASE_APP_ID,
};

if (!firebaseConfig.apiKey || !firebaseConfig.projectId) {
  console.error("Missing FIREBASE_* env vars in scripts/.env");
  process.exit(1);
}

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// 55 realistic water purifier catalog items across 5 categories
// Replace imageUrl with your Cloudinary URLs after uploading product images
const CATALOG = [
  // Purifiers (15)
  ["Califnco AquaPure RO+UV 12L", "Purifiers", 14999, 10500, 25, "7-stage RO+UV+UF+TDS controller with 12L food-grade tank."],
  ["Califnco MineralPro Copper RO 10L", "Purifiers", 16499, 11800, 18, "Active copper infusion with RO+UV+MTDS purification."],
  ["Califnco AlkalineMax RO+UV+ALK 15L", "Purifiers", 18999, 13500, 15, "pH-balanced alkaline water purifier for large families."],
  ["Califnco CompactWall UV+UF 8L", "Purifiers", 8499, 5900, 30, "Zero-wastage UV+UF purifier ideal for low-TDS municipal water."],
  ["Califnco UnderSink RO 10L", "Purifiers", 17499, 12400, 12, "Space-saving under-the-counter RO system with pressurized tank."],
  ["Califnco Commercial RO 50 LPH", "Purifiers", 34999, 25500, 8, "Heavy-duty 50 LPH commercial purifier for offices and clinics."],
  ["Califnco Commercial RO 100 LPH", "Purifiers", 54999, 41000, 5, "Industrial stainless-steel skid 100 LPH RO plant."],
  ["Califnco SmartIoT RO+UV 12L", "Purifiers", 21999, 15800, 10, "Wi-Fi enabled purifier with real-time TDS & filter life alerts."],
  ["Califnco ZincShield RO+UV+UF 10L", "Purifiers", 15499, 11000, 20, "Enriches water with essential zinc and copper minerals."],
  ["Califnco GravityPure Non-Electric 20L", "Purifiers", 2999, 2100, 40, "Electricity-free UF gravity purifier for rural & backup use."],
  ["Califnco HotCold RO Purifier", "Purifiers", 24999, 18200, 9, "Instant hot, cold, and ambient RO+UV purified water."],
  ["Califnco EcoRO Zero-Waste 10L", "Purifiers", 13999, 9800, 22, "High-recovery RO membrane saving up to 60% water."],
  ["Califnco BabySafe UV+RO 8L", "Purifiers", 15999, 11400, 14, "Double UV sterilization tailored for infant formula safety."],
  ["Califnco StainlessTank RO+UV 12L", "Purifiers", 22999, 16500, 11, "304-grade stainless steel storage tank for zero plastic contact."],
  ["Califnco CounterTop Mini UV 5L", "Purifiers", 6999, 4800, 28, "Portable plug-and-play UV purifier for bachelor pads & hostels."],

  // Dispensers (10)
  ["Califnco FloorStanding Hot & Cold Dispenser", "Dispensers", 11999, 8600, 16, "Bottom-loading dispenser with child-lock hot water tap."],
  ["Califnco TableTop Water Dispenser", "Dispensers", 6499, 4500, 24, "Compact hot/normal/cold dispenser for office desks."],
  ["Califnco Built-In RO Dispenser 20L", "Dispensers", 26999, 19500, 7, "Direct-piping RO purifier integrated into a floor dispenser."],
  ["Califnco Stainless Cooling Dispenser 40L", "Dispensers", 29999, 22000, 6, "High-capacity stainless steel water cooler for schools."],
  ["Califnco Touchless Sensor Dispenser", "Dispensers", 14999, 10800, 10, "Infrared hands-free dispensing for hospitals and lobbies."],
  ["Califnco Alkaline Bottle Dispenser", "Dispensers", 9499, 6800, 15, "Top-loading dispenser with built-in alkaline mineral cartridge."],
  ["Califnco Mini USB Rechargeable Pump Dispenser", "Dispensers", 799, 480, 80, "Universal 20L jar automatic USB-C water dispenser."],
  ["Califnco Office Dual-Tap Cooler 60L", "Dispensers", 36999, 27500, 4, "Dual-faucet heavy-duty chilled water dispenser."],
  ["Califnco Glass-Front Luxury Dispenser", "Dispensers", 17999, 13000, 9, "Tempered glass front panel with digital temperature display."],
  ["Califnco Ceramic Counter Dispenser 12L", "Dispensers", 3499, 2400, 20, "Natural terracotta-glazed countertop water dispenser."],

  // Pumps (10)
  ["Califnco 75 GPD RO Booster Pump 24V", "Pumps", 1899, 1250, 50, "Low-noise copper-winding 24V DC diaphragm booster pump."],
  ["Califnco 100 GPD Heavy Duty Booster Pump", "Pumps", 2299, 1550, 45, "High-pressure 100 GPD RO pump for high-TDS borewell water."],
  ["Califnco 150 GPD Commercial Booster Pump", "Pumps", 3499, 2450, 25, "36V DC pump designed for 25-50 LPH commercial RO systems."],
  ["Califnco 300 GPD Grand RO Pump", "Pumps", 4999, 3600, 18, "Heavy-duty head pump for 100 LPH commercial RO plants."],
  ["Califnco 50 GPD Silent Domestic Pump", "Pumps", 1599, 1050, 60, "Ultra-quiet vibration-damped booster pump for home RO."],
  ["Califnco Raw Water Feed Pump 0.5 HP", "Pumps", 4299, 3100, 15, "Self-priming feed pump for multi-stage sand/carbon vessels."],
  ["Califnco Dosing Pump Antiscalant", "Pumps", 5499, 4000, 12, "Precision chemical dosing pump for commercial RO membranes."],
  ["Califnco High-Pressure SS Multistage Pump", "Pumps", 12999, 9600, 6, "Vertical stainless-steel pump for 250+ LPH RO plants."],
  ["Califnco 24V Submersible Tank Pump", "Pumps", 999, 650, 35, "Compact DC transfer pump for under-sink RO tanks."],
  ["Califnco Pump Head Repair Kit (75/100 GPD)", "Pumps", 599, 360, 70, "Complete diaphragm & cam bearing assembly for RO pumps."],

  // Filters (10)
  ["Califnco 80 GPD High-Rejection RO Membrane", "Filters", 1499, 950, 90, "Thin-film composite RO membrane rated up to 2500 ppm TDS."],
  ["Califnco 100 GPD Salt-Shield Membrane", "Filters", 1799, 1150, 75, "98% salt rejection membrane for hard borewell water."],
  ["Califnco 5-Micron Spun Sediment Filter (Pack of 4)", "Filters", 499, 280, 120, "10-inch polypropylene spun sediment pre-filter cartridges."],
  ["Califnco Granular Activated Carbon (GAC) Filter", "Filters", 549, 330, 85, "Coconut-shell activated carbon for chlorine & odor removal."],
  ["Califnco CTO Carbon Block Cartridge 10\"", "Filters", 599, 360, 80, "Compressed carbon block for fine chemical & VOC adsorption."],
  ["Califnco Post-Carbon Alkaline + Copper Cartridge", "Filters", 899, 550, 65, "Enhances taste, raises pH, and infuses bio-available copper."],
  ["Califnco Hollow Fiber UF Membrane 0.01µm", "Filters", 699, 420, 70, "Ultrafiltration cartridge removing bacteria & cysts without power."],
  ["Califnco Inline Sediment + Carbon Combo Kit", "Filters", 1199, 750, 55, "Complete 1-year domestic RO pre-filter replacement kit."],
  ["Califnco 4040 Commercial RO Membrane", "Filters", 8999, 6600, 14, "4x40 inch industrial brackish-water RO membrane element."],
  ["Califnco Iron & Arsenic Removal Cartridge", "Filters", 1299, 850, 40, "Specialty resin pre-filter for high-iron groundwater."],

  // Spares (10)
  ["Califnco 24V 2.5A SMPS Power Adapter", "Spares", 549, 340, 100, "Surge-protected DC power supply for domestic RO purifiers."],
  ["Califnco 1/4\" Solenoid Valve (SV) 24V DC", "Spares", 399, 230, 110, "Brass-core auto shut-off solenoid valve for RO systems."],
  ["Califnco 11W UV Lamp + Quartz Glass Sleeve", "Spares", 649, 410, 75, "Germicidal 254nm UV-C replacement tube with quartz sleeve."],
  ["Califnco UV Choke / Ballast 11W", "Spares", 449, 270, 80, "Electronic ballast with LED indicator for 11W UV chambers."],
  ["Califnco 10-Inch Heavy Pre-Filter Housing + Spanner", "Spares", 499, 300, 95, "Food-grade polypropylene bowl with O-ring and wrench."],
  ["Califnco TDS Meter Digital Pen", "Spares", 349, 190, 120, "Instant 0–9990 ppm digital water quality tester."],
  ["Califnco Auto-Flush Timer + Flow Restrictor 450cc", "Spares", 299, 160, 130, "18-second membrane auto-flush controller + FR450."],
  ["Califnco 1/4\" Food-Grade LLDPE RO Pipe (10m)", "Spares", 249, 130, 150, "Flexible burst-resistant tubing for RO installations."],
  ["Califnco Push-Fit Elbow & Tee Connector Kit (20 pcs)", "Spares", 399, 220, 100, "Leak-proof quick-connect fittings for 1/4\" RO tubing."],
  ["Califnco Float Valve + High-Pressure Switch", "Spares", 349, 200, 90, "Auto tank-full cutoff float & HP switch for RO purifiers."],
];

const CATEGORY_IMG = {
  Purifiers: "https://images.unsplash.com/photo-1585421514738-01798e348b17?auto=format&fit=crop&w=600&q=80",
  Dispensers: "https://images.unsplash.com/photo-1548839140-29a749e1cf4d?auto=format&fit=crop&w=600&q=80",
  Pumps: "https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=600&q=80",
  Filters: "https://images.unsplash.com/photo-1563453392212-326f5e854473?auto=format&fit=crop&w=600&q=80",
  Spares: "https://images.unsplash.com/photo-1581092918056-0c4c3acd3789?auto=format&fit=crop&w=600&q=80",
};

async function seed() {
  console.log(`Seeding ${CATALOG.length} products into Firestore...`);
  for (let i = 0; i < CATALOG.length; i++) {
    const [name, category, retailPrice, wholesalePrice, stock, description] = CATALOG[i];
    const id = `prod_${String(i + 1).padStart(3, "0")}`;
    await setDoc(doc(db, "products", id), {
      id,
      name,
      category,
      retailPrice,
      wholesalePrice,
      stock,
      description,
      imageUrl: CATEGORY_IMG[category],
      createdAt: new Date().toISOString(),
    });
  }
  console.log("Done! Seeded", CATALOG.length, "products.");
  process.exit(0);
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
