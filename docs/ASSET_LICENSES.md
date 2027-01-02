# Asset Provenance & License Log (Phases 1–3)

Every 3D model, PBR texture set, and HDR environment used in VICE COAST: BILLIONAIRE UNDERGROUND is legally usable under explicit open licenses listed below. **No GTA assets, ripped game files, or unverified downloads are used.**

| Asset | Source | Author / Provider | License | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `ferrari.glb` + `ferrari_ao.png` | Official Three.js examples (`mrdoob/three.js`) | `vicent091036` (Ferrari 458 Spider) | **CC BY 4.0** | Maranello 458 Spyder. Draco decoder hosted locally from `@babylonjs/core`. Credit displayed in Garage. |
| `cars/centenario.glb` | Sketchfab (`hunghdvn/car-racing` optimized GLB) | `SDC` (Lamborghini Centenario LP 770-4) | **CC BY 4.0** | Toro Centenaria V12 + AI street rival. Commercial use allowed with credit. |
| `cars/mclaren/scene.gltf` | Sketchfab (`anujsehrawat1/mclaren-3d-showroom`) | `LC Design` (McLaren P1 GTR 2015) | **CC BY 4.0** | Woking P1 GTR. Commercial use allowed with credit. |
| `cars/930.glb` | Sketchfab (`hunghdvn/car-racing` optimized GLB) | `Lionsharp` (Porsche 911 Turbo 930) | **CC BY 4.0** | Stuttgart 930 Turbo + AI street rival. |
| `cars/carrera.glb` | Sketchfab (`hunghdvn/car-racing` optimized GLB) | `Lionsharp Studios` (Porsche 911 Carrera 4S) | **CC BY-SA 4.0** | Stuttgart 911 Carrera 4S. Derivative GLB remains CC BY-SA 4.0; credited in Garage. |
| `cars/r34.glb` | Sketchfab (`hunghdvn/car-racing` optimized GLB) | `Lexyc16` (Nissan Skyline GT-R R34) | **CC BY 4.0** | Kuro GT-R Spec-V + VCPD Police Interceptor base livery with red/blue lightbar. |
| `cars/s15.glb` | Sketchfab (`hunghdvn/car-racing` optimized GLB) | `autoNgraphic` (Nissan Silvia S15) | **CC BY 4.0** | Drift Silvia S15 Pro. |
| `palm_tree.glb`, `coconut_palm.glb` | Mint Free 3D Library (`mint.gg`) | Mint | **CC0 1.0 (Public Domain)** | No attribution required; commercial use allowed. |
| `street_lamp_02`, `fire_hydrant`, `metal_trash_can`, `modular_street_seating`, `concrete_road_barrier_02`, `planter_box_01`, `fern_02` | Poly Haven (`polyhaven.com`) | Poly Haven Contributors | **CC0 1.0 (Public Domain)** | Photogrammetry / scanned street furniture & tropical foliage. |
| `asphalt_04`, `hexagonal_concrete_paving`, `brushed_concrete_03`, `coast_sand_01`, `palm_tree_bark` | Poly Haven (`polyhaven.com`) | Poly Haven Contributors | **CC0 1.0 (Public Domain)** | Phase 1 base PBR layers; boulevard road markings & wear composited cleanly from `asphalt_04`. |
| `aerial_grass_rock`, `rock_wall_04`, `dark_wooden_planks`, `clay_plaster`, `asphalt_pit_lane` | Poly Haven (`polyhaven.com`) | Poly Haven Contributors | **CC0 1.0 (Public Domain)** | Phase 2 open-world district PBR texture sets: countryside/mountain terrain, cliff outcrops, marina piers & yacht teak decks, Palms Key luxury villa stucco, and airport runway normal detail. |
| `day.hdr` (`blue_lagoon_sunny`), `sunset.hdr` (`alkantstrand_sunset`), `night.hdr` (`blue_lagoon_night`), `rain.hdr` (`clark_bay_beach_night`) | Poly Haven (`polyhaven.com`) | Poly Haven Contributors | **CC0 1.0 (Public Domain)** | Real 1K HDRI coastal lighting probes. |
| `Facade021A` – `Facade025A` | ambientCG (`ambientcg.com`) | Lennart Demes / ambientCG | **CC0 1.0 (Public Domain)** | Real glass curtain-wall skyscraper facade PBR sets; night window emission masks generated from glass roughness. |
| `flake_normal.png`, `puddle_mask.png`, `crosswalk.png`, `storefront_albedo.jpg`, `storefront_emissive.jpg` | Generated locally in build pipeline | Original | **Original** | Procedural micro-flake normal, seamless periodic toroidal puddle mask, crosswalk striping, and ground-floor lobby storefront glazing. |
| Open-world districts, cable-stayed bridges, mountain terrain, ocean/sky GLSL shaders, garage showroom turntable, custom 3D spoilers/bodykits, police lightbars & roadblocks, race gates | Built originally in TypeScript / GLSL | Original | **Original** | Original architecture, shaders, physics, AI racing, pursuit mechanics, and Web Audio synthesis. |

> **Honest Bugatti Note:** No freely downloadable Bugatti Chiron/Veyron GLB with an explicit **CC BY 4.0 / CC0** license was verified during Phase 3 sourcing (unlicensed GitHub mirrors were deliberately skipped). To stay 100% compliant, the Phase 3 lineup ships **7 verified distinct CC BY / CC BY-SA licensed models** spanning Ferrari, Lamborghini, McLaren, Porsche (×2), Skyline GT-R, and Silvia S15; a dedicated Bugatti-inspired W16 hypercar mesh can be slotted in seamlessly once a royalty-free asset is purchased or commissioned.
