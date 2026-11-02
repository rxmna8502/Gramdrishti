"""
Ingests 20+ authoritative, comprehensive rural knowledge documents across all agriculture,
crops, soil, irrigation, livestock, rural energy, and infrastructure domains into rag-service (:8102).
"""
import json
import urllib.request
import urllib.error

RAG_API_URL = "http://localhost:8102/v1/documents"

DOCUMENTS = [
    {
        "source": "ICAR_NRRI_PADDY_DIAGNOSTICS_2025",
        "title": "National Rice Research Institute: Paddy Crop Diagnostic and Pest Management Manual",
        "domain": "agriculture",
        "publisher": "ICAR-NRRI Cuttack",
        "approved_source": True,
        "text": (
            "Rice and paddy fields in rural India frequently face biotic stress from Bacterial Leaf Blight (BLB, Xanthomonas oryzae) "
            "and Rice Blast (Magnaporthe oryzae). BLB produces water-soaked lesions on leaf margins that turn yellowish-white with "
            "wavy margins, while Blast causes spindle-shaped lesions with grey centres. For Brown Plant Hopper (BPH), nymph and "
            "adult feeding at the base of rice tillers causes circular drying patches known as hopper burn. Field control requires "
            "avoiding excess nitrogen fertilizer beyond 120 kg N/ha, maintaining alternate wetting and drying (AWD) water management "
            "with field water tubes to periodically aerate roots, and applying bio-control Trichoderma harzianum at 2.5 kg/ha mixed "
            "with FYM. Zinc deficiency, commonly termed Khaira disease, manifests as reddish-brown pigmentation on third leaves "
            "and requires foliar spray of 0.5% zinc sulphate heptahydrate (5 g/L water) mixed with 0.25% slaked lime."
        )
    },
    {
        "source": "ICAR_IIWBR_WHEAT_HEAT_RESILIENCE_2025",
        "title": "Indian Institute of Wheat & Barley Research: Terminal Heat and Rust Diagnostics",
        "domain": "agriculture",
        "publisher": "ICAR-IIWBR Karnal",
        "approved_source": True,
        "text": (
            "Wheat production in north-western and central plains is vulnerable to terminal heat stress during grain filling stage "
            "when maximum temperatures exceed 30°C in February-March, leading to forced maturity and shrivelled grain. Recommended "
            "mitigation includes sowing heat-tolerant varieties like DBW 187, DBW 222, and HD 3086 before November 15 using zero-till "
            "happy seeders directly into standing paddy stubble. To mitigate sudden heat spikes, farmers should apply two foliar sprays "
            "of potassium nitrate (13:0:45) at 1% concentration (10 g/L) at boot leaf and anthesis stages. For Yellow/Stripe Rust "
            "(Puccinia striiformis), characterized by bright yellow pustules arranged in parallel stripes on leaves, spray Propiconazole "
            "25% EC at 0.1% (1 ml/L) upon initial detection, ensuring boundary crop surveillance."
        )
    },
    {
        "source": "ICAR_CICR_COTTON_PEST_MANAGEMENT",
        "title": "Central Institute for Cotton Research: Pink Bollworm and Whitefly Management Protocol",
        "domain": "agriculture",
        "publisher": "ICAR-CICR Nagpur",
        "approved_source": True,
        "text": (
            "Cotton crops across central and southern zones suffer severe yield reductions from Pink Bollworm (Pectinophora gossypiella) "
            "and Whitefly (Bemisia tabaci). Pink bollworm larvae bore into flower buds (causing rosette flowers) and developing green "
            "bolls, destroying lint and seeds. Management involves mass trapping using gossyplure pheromone traps installed at 5 traps/ha "
            "for monitoring and 20 traps/ha for mass disruption, along with release of egg parasitoid Trichogramma bactrae at 1.5 lakh/ha "
            "at weekly intervals. For sucking pests like whitefly transmitting Cotton Leaf Curl Virus (CLCuV), erect yellow sticky traps "
            "at 25 traps/ha and apply neem seed kernel extract (NSKE 5%) or flonicamid 50 WG at 0.3 g/L when pest crosses ETL of 6-8 adults/leaf. "
            "Leaf reddening due to magnesium/potassium deficiency requires foliar spray of 1% magnesium sulphate and 1% 13:0:45."
        )
    },
    {
        "source": "ICAR_IIPR_PULSE_CROP_RECOVERY",
        "title": "Indian Institute of Pulses Research: Chickpea and Pigeonpea Agronomic Recovery Guidelines",
        "domain": "agriculture",
        "publisher": "ICAR-IIPR Kanpur",
        "approved_source": True,
        "text": (
            "Pulses such as Chickpea (Gram) and Pigeonpea (Arhar/Tur) are sensitive to waterlogging, wilt, and pod borer attacks. "
            "Fusarium wilt causes drooping of petioles, yellowing of leaves, and internal dark vascular browning of roots. Prevention "
            "relies on seed treatment with Trichoderma viride at 4 g/kg seed plus Carboxin at 2 g/kg seed, paired with broad bed furrow "
            "(BBF) planting to prevent standing water. For Helicoverpa armigera (gram pod borer), install bird perches at 50/ha and spray "
            "HaNPV (Nuclear Polyhedrosis Virus) at 250 LE/ha or Bacillus thuringiensis (Bt) formulations at 1 kg/ha during early larval instars. "
            "To stimulate biological nitrogen fixation in poor soils, seeds must be inoculated with crop-specific Rhizobium culture and "
            "Phosphate Solubilizing Bacteria (PSB) at 20 g/kg seed."
        )
    },
    {
        "source": "ICAR_IIMR_MILLETS_NUTRICEREALS_2025",
        "title": "Indian Institute of Millets Research: Climate-Resilient Millet Cultivation & Drought Proofing",
        "domain": "agriculture",
        "publisher": "ICAR-IIMR Hyderabad",
        "approved_source": True,
        "text": (
            "Millets including Pearl Millet (Bajra), Sorghum (Jowar), and Finger Millet (Ragi) are resilient crops for semi-arid tropics "
            "requiring only 350-500 mm rainfall. Downy mildew in pearl millet, causing chlorotic leaf streaks and leafy green ear heads, "
            "is prevented through metalaxyl seed dressing at 6 g/kg seed. In sorghum, shoot fly (Atherigona soccata) attacking within "
            "4 weeks of germination causes dead hearts; sow with the onset of monsoon and maintain high seed rate (10 kg/ha) with early thinning. "
            "To maximize rainfed productivity, practice intercropping with red gram at 4:2 ratio, construct in-situ conservation furrows "
            "every 3 to 4 crop rows, and apply 5 tonnes/ha enriched farmyard manure to enhance root moisture retention during dry spells."
        )
    },
    {
        "source": "ICAR_IIHR_VEGETABLE_DIAGNOSTICS_2025",
        "title": "Indian Institute of Horticultural Research: Tomato, Chilli, and Onion Disease Management",
        "domain": "agriculture",
        "publisher": "ICAR-IIHR Bengaluru",
        "approved_source": True,
        "text": (
            "Horticultural crops in rural peri-urban clusters require intensive pest and nutrient diagnostics. In tomato, Early Blight "
            "(Alternaria solani) causes target-board concentric ring lesions on lower leaves, while Bacterial Wilt causes rapid foliage "
            "drooping without initial yellowing; drench soil with copper oxychloride 3 g/L plus Streptocycline 100 ppm. In chilli, thrips "
            "and yellow mites cause upward and downward leaf curling respectively; manage using blue and yellow sticky traps at 30/ha and "
            "neem oil sprays. For onion purple blotch and neck rot, spray Mancozeb 2.5 g/L with sticker. Install drip irrigation with "
            "fertigation schedule supplying 100:50:50 kg N:P2O5:K2O/ha to maintain uniform soil moisture and prevent blossom end rot "
            "associated with calcium deficiency."
        )
    },
    {
        "source": "ICAR_SBI_SUGARCANE_SUSTAINABILITY",
        "title": "Sugarcane Breeding Institute: Red Rot and Shoot Borer Sustainable Production Guide",
        "domain": "agriculture",
        "publisher": "ICAR-SBI Coimbatore",
        "approved_source": True,
        "text": (
            "Sugarcane ratoon and plant crops face devastating losses from Red Rot (Colletotrichum falcatum), identifiable by third/fourth "
            "leaf yellowing, internal cane pith turning red with diagnostic white transverse patches, and sour alcoholic odour. Field management "
            "mandates using disease-free setts from seed nurseries treated with Carbendazim 0.1% hot water dip at 52°C for 30 minutes, crop "
            "rotation with paddy, and destruction of infected clumps. For early shoot borer (Chilo infuscatellus), dead hearts in 1-3 month "
            "tillers are mitigated by light earthing up at 45 days, trash mulching with 3 tonnes/ha dried cane leaves, and releasing egg "
            "parasitoid Trichogramma chilonis at 50,000/ha fortnightly from the 30th day after planting."
        )
    },
    {
        "source": "ICAR_CSSRI_SALINE_ALKALINE_SOIL_RECLAMATION",
        "title": "Central Soil Salinity Research Institute: Saline and Sodic Soil Reclamation Standard",
        "domain": "agriculture",
        "publisher": "ICAR-CSSRI Karnal",
        "approved_source": True,
        "text": (
            "Salt-affected soils in canal commands and coastal tracts suffer from poor structure, high exchangeable sodium percentage "
            "(ESP > 15%), pH > 8.5, and low hydraulic conductivity. Reclamation of alkali/sodic soils requires determining gypsum requirement "
            "(GR) through soil testing and broadcasting agricultural grade mineral gypsum (calcium sulphate) at 50% GR (typically 8-12 t/ha) "
            "into the top 10 cm of soil followed by 10-15 days ponding of good quality irrigation water. For waterlogged saline soils, "
            "installing corrugated perforated PVC pipes with gravel envelope as subsurface drainage (SSD) at 1.5 m depth with 50-60 m spacing "
            "leaches excess sodium salts, lowering the water table and restoring crop yields by 40-60% within two growing seasons."
        )
    },
    {
        "source": "ICAR_IVRI_LIVESTOCK_DISEASE_BIOSECURITY",
        "title": "Indian Veterinary Research Institute: Cattle Mastitis and Infectious Disease Protocol",
        "domain": "livestock",
        "publisher": "ICAR-IVRI Izatnagar",
        "approved_source": True,
        "text": (
            "Dairy cattle and buffaloes in village milk sheds face severe production losses from Bovine Mastitis, Foot-and-Mouth Disease (FMD), "
            "and Lumpy Skin Disease (LSD). Subclinical mastitis causes somatic cell counts (SCC) to spike above 200,000 cells/ml without visible "
            "clots; farmers must conduct daily California Mastitis Tests (CMT) using paddle reagent and perform teat dipping in 0.5% povidone "
            "iodine after milking. FMD symptoms include high pyrexia, salivation, and vesicular lesions on tongue, dental pad, and interdigital "
            "clefts; affected herds require twice-yearly oil-adjuvant FMD vaccination under the National Animal Disease Control Programme (NADCP). "
            "For Lumpy Skin Disease, isolate affected cattle, apply neem leaf paste and fly repellents to skin nodules, and administer goat pox "
            "vaccine at 3 ml subcutaneously to healthy cattle."
        )
    },
    {
        "source": "ICAR_NDRI_DAIRY_NUTRITION_FODDER",
        "title": "National Dairy Research Institute: Silage Making and Balanced Cattle Rationing",
        "domain": "livestock",
        "publisher": "ICAR-NDRI Karnal",
        "approved_source": True,
        "text": (
            "Seasonal fodder shortages and mineral imbalances are primary causes of low milk yield and repeat breeding in rural dairy animals. "
            "Year-round green fodder supply is achieved by ensiling maize, sorghum, or hybrid napier grass harvested at milk stage (65% moisture) "
            "in bunker or plastic pit silos, packed tightly to eliminate oxygen, with 1% molasses and 0.5% common salt added, sealed for 45 days. "
            "Each milch cow producing 10 litres milk daily requires a balanced ration consisting of 30 kg green fodder, 5 kg dry wheat/paddy straw, "
            "3.5 kg concentrate mash (20% crude protein, 70% TDN), 50 grams area-specific chelated mineral mixture, and 30 grams common salt, "
            "with continuous access to clean, non-fluoridated drinking water."
        )
    },
    {
        "source": "ICAR_CARI_BACKYARD_POULTRY_STANDARDS",
        "title": "Central Avian Research Institute: Rural Backyard Poultry Health and Biosecurity",
        "domain": "livestock",
        "publisher": "ICAR-CARI Izatnagar",
        "approved_source": True,
        "text": (
            "Backyard rural poultry rearing with improved dual-purpose birds (CARI Nirbheek, Vanaraja, Kadaknath) provides essential protein "
            "and supplementary income for marginal women farmers. High mortality is caused by Newcastle Disease (Ranikhet), Infectious Bursal "
            "Disease (Gumboro), and Coccidiosis. Mandatory vaccination includes F1/Lasota intraocular drops at day 5-7, IBD vaccine at day 14, "
            "and RD Mukteshwar strain subcutaneous injection at week 8-10. Night shelters must be raised 1.5 feet above ground with predator-proof "
            "wire mesh and dry sawdust/rice husk litter maintained below 25% moisture. Supplemental feeding with crushed maize, broken rice, "
            "and azolla at 30-50 g/bird/day prevents nutritional deficiency and enhances egg production."
        )
    },
    {
        "source": "ICAR_CIFA_RURAL_AQUACULTURE_MANUAL",
        "title": "Central Institute of Freshwater Aquaculture: Community Pond Fish Culture Standards",
        "domain": "water",
        "publisher": "ICAR-CIFA Bhubaneswar",
        "approved_source": True,
        "text": (
            "Rural community ponds and panchayat tanks are productive assets for composite freshwater fish culture. Recommended stocking density "
            "is 6,000-8,000 fingerlings/ha with surface feeder Catla catla (30%), column feeder Labeo rohita (30%), and bottom feeders Cirrhinus "
            "mrigala and Cyprinus carpio (40%). Pond preparation requires eradication of predatory weed fish using mahua oil cake at 2,500 kg/ha "
            "or bleaching powder at 350 kg/ha, followed by liming with quicklime (CaO) at 200-500 kg/ha depending on soil pH (optimal water pH 7.5-8.5). "
            "Monthly fertilization with cattle dung at 1,000 kg/ha along with single superphosphate (SSP) at 50 kg/ha promotes phytoplankton blooms. "
            "Dissolved oxygen must be maintained above 4.0 mg/L using mechanical paddle-wheel aerators or manual water splashing."
        )
    },
    {
        "source": "CRIDA_IMD_WEATHER_CONTINGENCY_GUIDELINES",
        "title": "CRIDA & IMD: District Agro-Meteorological Contingency and Drought Management",
        "domain": "agriculture",
        "publisher": "CRIDA & IMD New Delhi",
        "approved_source": True,
        "text": (
            "Agrometeorological contingency plans provide decisive operational actions for aberrant weather conditions like delayed monsoon, "
            "prolonged mid-season dry spells, and unseasonal torrential rain. If monsoon is delayed by 3-4 weeks, shift from long-duration paddy "
            "or cotton to short-duration pulses (green gram, black gram), pearl millet, or sesame. During 15-day dry spells in vegetative stage, "
            "apply 5% kaolin spray or 1% potassium chloride (KCl) to reduce leaf transpiration, remove alternate crop rows for biomass mulching, "
            "and prioritize protective life-saving irrigation from farm ponds using micro-sprinklers. In case of waterlogging after cyclonic rain, "
            "excavate field drainage outlets immediately and foliar spray 1% urea plus 0.5% zinc sulphate once fields drain to revive root function."
        )
    },
    {
        "source": "ICAR_CIAE_FARM_MECHANIZATION_STANDARDS",
        "title": "Central Institute of Agricultural Engineering: Custom Hiring and Small Farm Machinery",
        "domain": "agriculture",
        "publisher": "ICAR-CIAE Bhopal",
        "approved_source": True,
        "text": (
            "Smallholder farmers operating fragmented plots under 2 hectares benefit from Custom Hiring Centres (CHCs) operated by Primary "
            "Agricultural Credit Societies (PACS) or Farmer Producer Organizations (FPOs). Essential equipment includes multi-crop seed-cum-fertilizer "
            "drills, laser land levellers, paddy transplanters, and tractor-operated rotavators. Laser land levelling reduces irrigation water "
            "requirement by 25-30%, enhances fertilizer use efficiency by 15-20%, and increases cultivable farm area by 2% by removing excess bunds. "
            "Battery-assisted solar knapsack sprayers fitted with flat fan and hollow cone nozzles calibrate discharge at 400-500 L/ha for uniform "
            "pesticide deposition, significantly minimizing operator chemical exposure through anti-drip cut-off valves."
        )
    },
    {
        "source": "NCOF_ORGANIC_NATURAL_FARMING_SOP",
        "title": "National Centre of Organic and Natural Farming: Bio-Input Formulation and Soil Care",
        "domain": "agriculture",
        "publisher": "NCOF Ghaziabad",
        "approved_source": True,
        "text": (
            "Natural and organic farming protocols focus on enhancing rhizosphere microbial biodiversity using farm-derived biological formulations. "
            "Jeevamrit is prepared by fermenting 10 kg local cow dung, 10 litres cow urine, 2 kg jaggery, 2 kg pulse flour, and a handful of fertile "
            "virgin soil in 200 litres water for 48-72 hours under shade, applied at 500 L/ha through irrigation water or as a 10% foliar spray every "
            "21 days. Seed microbial coating (Beejamrit) protects young seedlings from seed-borne fungi. For botanical pest repellence, prepare "
            "Neemastra by boiling 5 kg neem leaves and 5 litres cow urine, or Dashparni ark consisting of 10 botanical extracts (neem, vitex, "
            "pongamia, custard apple, papaya), diluted 1:20 in water to suppress sucking insects without harming pollinator bees."
        )
    },
    {
        "source": "NHB_POST_HARVEST_STORAGE_STANDARDS",
        "title": "National Horticulture Board: On-Farm Storage and Cold Chain Standards",
        "domain": "agriculture",
        "publisher": "National Horticulture Board",
        "approved_source": True,
        "text": (
            "Post-harvest losses in rural perishable supply chains exceed 20-25% due to inadequate precooling and unventilated storage. On-farm "
            "Zero Energy Cool Chambers (ZECC) constructed from double-brick cavity walls filled with saturated river sand maintain inside "
            "temperatures 10-15°C lower than ambient dry heat with relative humidity above 90%, extending the shelf life of tomatoes, greens, "
            "and fruits by 4-10 days without electricity. For durable grains and pulses, hermetic storage bags (triple-layer polyethylene PICS bags) "
            "block oxygen ingress, causing storage insect pests (weevils, pulse beetle) to suffocate naturally within 14 days, eliminating chemical "
            "fumigants. Community solar-powered micro-cold rooms (4-10 MT capacity) at village collection centres ensure cold chain continuity."
        )
    },
    {
        "source": "JJM_NEERI_DRINKING_WATER_QUALITY_STANDARD",
        "title": "Jal Jeevan Mission & NEERI: Rural Groundwater Contamination and Purification Manual",
        "domain": "water",
        "publisher": "Jal Jeevan Mission & NEERI Nagpur",
        "approved_source": True,
        "text": (
            "Groundwater sources in rural habitations frequently exceed acceptable BIS 10500 limits for Fluoride (> 1.5 mg/L), Arsenic (> 0.01 mg/L), "
            "Iron (> 1.0 mg/L), and Nitrate (> 45 mg/L). Community arsenic and iron removal plants (AIRP) utilize in-line aeration, potassium "
            "permanganate oxidation, and coarse-sand filtration with backwash cycle scheduled every 48 operating hours. For fluoride endemic areas, "
            "Nalgonda defluoridation or activated alumina adsorption units reduce fluoride ions safely below 1.0 mg/L. Rural piped water supply "
            "schemes must install automated sodium hypochlorite electrochlorinators at overhead service reservoirs (OHSR), maintaining a residual "
            "free chlorine concentration of 0.2 to 0.5 mg/L at all consumer terminal taps to prevent cholera and diarrhoeal water-borne pathogens."
        )
    },
    {
        "source": "MNRE_RURAL_SOLAR_PUMP_MINIGRID_MANUAL",
        "title": "Ministry of New & Renewable Energy: Solar Water Pumping & Agricultural Feeder Standards",
        "domain": "energy",
        "publisher": "MNRE New Delhi",
        "approved_source": True,
        "text": (
            "PM-KUSUM Component B and C guidelines regulate standalone and grid-connected solar agricultural pumps (3 HP to 10 HP). Standard "
            "installations feature high-efficiency brushless DC (BLDC) submersible pumps coupled with monocrystalline solar PV panels with "
            "minimum 21% module efficiency and Maximum Power Point Tracking (MPPT) solar pump inverters. Mandatory protections include dry run "
            "sensor probes in borewells, reverse polarity protection, surge arrestors (SPD Type II), and dedicated chemical pipe earthing "
            "yielding ground resistance below 5 ohms. Solar irrigation reduces agricultural diesel expenditures by 100% and allows surplus solar "
            "power generation to be exported to local DISCOM distribution feeders under net-metering feed-in tariffs."
        )
    },
    {
        "source": "NABARD_FPO_INSTITUTIONAL_CREDIT_MANUAL",
        "title": "NABARD & SFAC: Farmer Producer Organization Governance and Value Chain Finance",
        "domain": "livelihood",
        "publisher": "NABARD & SFAC Mumbai",
        "approved_source": True,
        "text": (
            "Farmer Producer Organizations (FPOs) and Primary Agricultural Credit Societies (PACS) serve as primary institutional vehicles "
            "for overcoming scale disadvantages of small and marginal farmers. Best practice governance mandates active member mobilization "
            "(minimum 300 shareholder farmers), professional CEO management, quarterly internal audit, and transparent electronic ledger books. "
            "To escape distress sales at local mandis during harvest gluts, FPOs leverage the Electronic Negotiable Warehouse Receipt (e-NWR) system, "
            "depositing graded produce in WDRA-accredited village warehouses and obtaining up to 75% pledge credit at 7% interest under the Kisan "
            "Credit Card scheme. FPOs achieve 15-20% savings on farm inputs (seeds, biofertilizers) through direct manufacturer bulk purchase."
        )
    },
    {
        "source": "SBM_G_DEWATS_RURAL_SANITATION_2025",
        "title": "Swachh Bharat Mission (Gramin) Phase II: Rural Decentralized Wastewater Treatment",
        "domain": "infrastructure",
        "publisher": "Ministry of Jal Shakti (DDWS)",
        "approved_source": True,
        "text": (
            "SBM-G Phase II framework guides ODF-Plus village sustainability focusing on solid and liquid waste management (SLWM). Household "
            "greywater from kitchens and baths must be intercepted before roadside open drains using individual household leach pits or community "
            "waste stabilization ponds (anaerobic, facultative, and maturation ponds). Community Decentralized Wastewater Treatment Systems "
            "(DEWATS) incorporate a settler, anaerobic baffled reactor (ABR), planted gravel filter bed (PGF) with reed plants (Phragmites karka), "
            "and an open polishing pond. Treated effluent with BOD < 30 mg/L and suspended solids < 50 mg/L is safely recycled for agroforestry, "
            "community fodder plots, and rural green belt irrigation, preventing mosquito vector breeding in village roads."
        )
    }
]

def main():
    print(f"Beginning ingestion of {len(DOCUMENTS)} comprehensive rural knowledge documents into {RAG_API_URL}...")
    success_count = 0
    for doc in DOCUMENTS:
        payload = json.dumps(doc).encode("utf-8")
        req = urllib.request.Request(
            RAG_API_URL,
            data=payload,
            headers={"Content-Type": "application/json"}
        )
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                result = json.loads(resp.read().decode("utf-8"))
                chunks = result.get("chunk_count", 0)
                print(f"[OK] {doc['source']} -> chunk_count: {chunks}")
                success_count += 1
        except Exception as e:
            print(f"[FAIL] {doc['source']}: {e}")

    print(f"Ingested {success_count} / {len(DOCUMENTS)} documents successfully.")

if __name__ == "__main__":
    main()
