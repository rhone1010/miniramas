# LITEN & Co. — Approved 150-Tile World Mapping for Codex

**Source:** November 9 complete effect-by-effect audit (reproduced in full below), with approved category overrides and seven new period-costume tiles from production commit `2eccf328`.

## Authoritative instructions (override original proposed categories below)

- **Portraits:** `daguerreotype` moves from Artists Studio to **Ages Past**.
- **Pets:** `victorian`, `elizabethan`, `persian_court`, `deco_twenties`, `samurai` move from Artists Studio to **Ages Past**. `art_deco` stays Artists Studio.
- **Groups:** Original proposed assignments remain unchanged; no Ages Past world.
- **Seven new Portraits tiles** belong to **Ages Past**, one selectable tile per man/woman pair:

| Tile ID | Paired woman-side variant ID | World |
|---|---|---|
| `fabulous_fifties_man` | `fabulous_fifties_woman` | Ages Past |
| `disco_king` | `disco_queen` | Ages Past |
| `union_soldier` | `southern_belle` | Ages Past |
| `egyptian_pharaoh` | `egyptian_queen` | Ages Past |
| `roman_general` | `roman_empress` | Ages Past |
| `viking_warrior` | `viking_shieldmaiden` | Ages Past |
| `wwii_soldier` | `rosie_the_riveter` | Ages Past |

**Final expected counts:**

| Series | Artists Studio | Elemental | Toys | Ages Past | Total |
|---|---:|---:|---:|---:|---:|
| Portraits | 15 | 26 | 10 | 15 | 66 |
| Pets | 12 | 13 | 6 | 5 | 36 |
| Groups | 21 | 17 | 10 | 0 | 48 |
| **Total** | **48** | **56** | **26** | **20** | **150** |

**Implementation rules:** Use the exact original 143 IDs from the audit below and the seven new tile IDs above. Preserve woman-variant pairing via the current registry's `womanVariant` / `variantOf` relationships and helpers, rather than assuming `_woman` suffixes. Each tile belongs to exactly one world; paired woman-side variants are not extra gallery tiles. Do not change prompts, preview assets, generation, Classic UI, or Shape. No deployment.

---

# Original November 9 Audit (complete, unmodified)

> **Note:** The original audit's proposed category column and counts are historical. The overrides above govern whenever they conflict.

**The current selectable catalogs contain 143 effects: 59 Portraits, 36 Pets, and 48 Groups.**

Audited November 9, 2026, against `release/production` at **`2b1507ea`**, matching the live Production commit. All three publicly served registry files returned HTTP 200 and matched the release checkout.

“Selectable” below means offered by the current gallery filters. I did not run artwork generation.

**Counts and proposed allocation**

| Series    | Current selectable effects | Current silos | Artists Studio | Elemental | Toys   | Ages Past | Proposed total |
| --------- | -------------------------- | ------------- | -------------- | --------- | ------ | --------- | -------------- |
| Portraits | 59                         | 9             | 16             | 26        | 10     | 7         | **59**         |
| Pets      | 36                         | 5             | 17             | 13        | 6      | —         | **36**         |
| Groups    | 48                         | 8             | 21             | 17        | 10     | —         | **48**         |
| **Total** | **143**                    | **22**        | **54**         | **56**    | **26** | **7**     | **143**        |

Every selectable effect has exactly one proposed assignment. There are **no omitted effects, duplicate assignments, or invented IDs**.

Assignments marked **†** need your review. They are included provisionally so the totals remain complete.

**Authoritative sources**

All paths below are within `E:\Dev\_release\liten-release`, inspected November 9, 2026.

| Series    | Authoritative definitions and grouping                                                                                                                                                                                                                                                                                           | Customer-facing registry                                                                               |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Portraits | [effect-registry.ts, line 72 (line 72)]\(E:/Dev/\_release/liten-release/lib/v1/portraits/effect-registry.ts:72)—228 lines; defines silos, effect names, IDs and status                                                                                                                                                           | [effect-registry.js (line 8)]\(E:/Dev/\_release/liten-release/public/effect-registry.js:8)—838 lines   |
| Pets      | [pets-catalog-35.ts, line 61 (line 61)]\(E:/Dev/\_release/liten-release/lib/v1/pets/pets-catalog-35.ts:61)—398 lines; engine IDs and names. Current gallery grouping is in the public registry; [pets-discovery-data.json (line 1)]\(E:/Dev/\_release/liten-release/lib/v1/pets/pets-discovery-data.json:1)—252 lines—matches it | [pets-registry.js (line 48)]\(E:/Dev/\_release/liten-release/public/pets-registry.js:48)—345 lines     |
| Groups    | [groups-effects.ts, line 274 (line 274)]\(E:/Dev/\_release/liten-release/lib/v1/groups/groups-effects.ts:274)—996 lines; engine definitions. [emit-groups-registry.js, line 58 (line 58)]\(E:/Dev/\_release/liten-release/scripts/emit-groups-registry.js:58)—374 lines; authoritative silo membership                           | [groups-registry.js (line 30)]\(E:/Dev/\_release/liten-release/public/groups-registry.js:30)—654 lines |

The active pages load these registries and filter selectable entries: [Portraits (line 4598)]\(E:/Dev/\_release/liten-release/public/discovery-consolidated-draft.html:4598), [Pets (line 4134)]\(E:/Dev/\_release/liten-release/public/pets.html:4134), and [Groups (line 9274)]\(E:/Dev/\_release/liten-release/public/groups.html:9274). Engine and public-registry IDs and labels match for all three series.

**Portraits — complete mapping**

Current silos: Toys **7**; Another Age **7**; Earth & Ore **7**; Light & Glass **7**; The Living World **7**; Made by Hand **6**; The Artists Gallery **7**; Ink & Paper **7**; Fantasy & Future **4**.

Exact names and IDs below come from the [current Portraits definitions (line 98)]\(E:/Dev/\_release/liten-release/lib/v1/portraits/effect-registry.ts:98).

| Exact effect name    | ID                       | Current silo        | Proposed category |
| -------------------- | ------------------------ | ------------------- | ----------------- |
| Marionettes          | `marionettes_portrait`   | Toys                | Toys              |
| Nesting Dolls        | `nesting_dolls_portrait` | Toys                | Toys              |
| Tin Wind-Ups         | `tin_windup_portrait`    | Toys                | Toys              |
| Atomic Age Robot     | `retro_robot`            | Toys                | Toys              |
| Action Figure        | `action_figure`          | Toys                | Toys              |
| Vinyl Figure         | `designer_vinyl`         | Toys                | Toys              |
| Plushy               | `plushy`                 | Toys                | Toys              |
| Elizabethan Portrait | `elizabethan`            | Another Age         | Ages Past         |
| Renaissance Portrait | `renaissance`            | Another Age         | Ages Past         |
| Deco Twenties        | `deco_twenties`          | Another Age         | Ages Past         |
| Victorian Portrait   | `victorian`              | Another Age         | Ages Past         |
| Samurai              | `samurai`                | Another Age         | Ages Past         |
| Wild West            | `wild_west`              | Another Age         | Ages Past         |
| Persian Court        | `persian_court`          | Another Age         | Ages Past         |
| Bronze               | `bronze`                 | Earth & Ore         | Elemental         |
| Iron                 | `iron`                   | Earth & Ore         | Elemental         |
| Quartzite            | `stone`                  | Earth & Ore         | Elemental         |
| Carved Jade          | `jade`                   | Earth & Ore         | Elemental         |
| Ebony                | `ebony`                  | Earth & Ore         | Elemental         |
| Reclaimed Bronze     | `reclaimed_bronze`       | Earth & Ore         | Elemental         |
| Crystallized         | `crystallized`           | Earth & Ore         | Elemental         |
| Stained Glass        | `stained_glass`          | Light & Glass       | Elemental †       |
| Frost & Ice          | `ice`                    | Light & Glass       | Elemental         |
| Liquid Mercury       | `mercury`                | Light & Glass       | Elemental         |
| Neon Drawing         | `neon`                   | Light & Glass       | Elemental †       |
| Sea Glass            | `sea_glass`              | Light & Glass       | Elemental         |
| Polished Gold        | `polished_gold`          | Light & Glass       | Elemental         |
| Mosaic               | `mosaic_portrait`        | Light & Glass       | Artists Studio †  |
| Living Reef          | `coral`                  | The Living World    | Elemental         |
| Tidewood             | `tidewood`               | The Living World    | Elemental         |
| Lichen Granite       | `lichen_granite`         | The Living World    | Elemental         |
| Petal Sculpture      | `petal_sculpture`        | The Living World    | Elemental         |
| Sand Form            | `sand_form`              | The Living World    | Elemental         |
| Sandstone            | `sandstone`              | The Living World    | Elemental         |
| Fire & Ember         | `fire_face`              | The Living World    | Elemental         |
| Chocolate            | `chocolate`              | Made by Hand        | Elemental         |
| Balloon              | `balloon_face`           | Made by Hand        | Toys †            |
| Quilted              | `quilted`                | Made by Hand        | Artists Studio    |
| Origami              | `origami`                | Made by Hand        | Artists Studio    |
| Porcelain            | `porcelain`              | Made by Hand        | Elemental         |
| Paper Puppets        | `paper_puppets_portrait` | Made by Hand        | Toys              |
| Impressionist        | `impressionist`          | The Artists Gallery | Artists Studio    |
| Watercolour          | `watercolour`            | The Artists Gallery | Artists Studio    |
| Charcoal & Chalk     | `charcoal_chalk`         | The Artists Gallery | Artists Studio    |
| Sheet Music          | `sheet_music`            | The Artists Gallery | Artists Studio    |
| Pencil Sketch        | `pencil_sketch`          | The Artists Gallery | Artists Studio    |
| Oil Impasto          | `oil_impasto`            | The Artists Gallery | Artists Studio    |
| Linocut              | `linocut`                | The Artists Gallery | Artists Studio    |
| Folded Book          | `folded_book`            | Ink & Paper         | Artists Studio    |
| Magic Energy         | `magic_energy`           | Ink & Paper         | Elemental †       |
| Ukiyo E              | `ukiyo_e`                | Ink & Paper         | Artists Studio    |
| Cubism               | `cubism`                 | Ink & Paper         | Artists Studio    |
| Art Deco             | `art_deco`               | Ink & Paper         | Artists Studio    |
| Art Nouveau          | `art_nouveau`            | Ink & Paper         | Artists Studio    |
| Daguerreotype        | `daguerreotype`          | Ink & Paper         | Artists Studio †  |
| Dragon Skin          | `dragon_skin`            | Fantasy & Future    | Elemental †       |
| Forest Guardian      | `forest_guardian`        | Fantasy & Future    | Elemental †       |
| Clockwork            | `clockwork`              | Fantasy & Future    | Toys              |
| Starfield            | `starfield`              | Fantasy & Future    | Elemental †       |

**Pets — complete mapping**

Current silos: Cast & Carved **7**; Made by Hand **8**; Painted **7**; Another Time **6**; Make Believe **8**.

Exact customer labels and grouping come from the [current Pets registry (line 48)]\(E:/Dev/\_release/liten-release/public/pets-registry.js:48).

| Exact effect name | ID                | Current silo  | Proposed category |
| ----------------- | ----------------- | ------------- | ----------------- |
| Bronze            | `bronze`          | Cast & Carved | Elemental         |
| Ebony             | `ebony`           | Cast & Carved | Elemental         |
| Stone             | `stone`           | Cast & Carved | Elemental         |
| Alabaster         | `alabaster`       | Cast & Carved | Elemental         |
| Polished Gold     | `polished_gold`   | Cast & Carved | Elemental         |
| Iron              | `iron`            | Cast & Carved | Elemental         |
| Carved Jade       | `jade`            | Cast & Carved | Elemental         |
| Plushy            | `plushy`          | Made by Hand  | Toys              |
| Mosaic            | `mosaic_portrait` | Made by Hand  | Artists Studio †  |
| Stained Glass     | `stained_glass`   | Made by Hand  | Elemental †       |
| Driftwood & Resin | `driftwood_resin` | Made by Hand  | Elemental         |
| Origami           | `origami`         | Made by Hand  | Artists Studio    |
| Porcelain         | `porcelain`       | Made by Hand  | Elemental         |
| Sheet Music       | `sheet_music`     | Made by Hand  | Artists Studio    |
| Quilted           | `quilted`         | Made by Hand  | Artists Studio    |
| Pencil Sketch     | `pencil_sketch`   | Painted       | Artists Studio    |
| Impressionist     | `impressionist`   | Painted       | Artists Studio    |
| Impasto Oil       | `oil_impasto`     | Painted       | Artists Studio    |
| Cubism            | `cubism`          | Painted       | Artists Studio    |
| Art Nouveau       | `art_nouveau`     | Painted       | Artists Studio    |
| Ukiyo-e           | `ukiyo_e`         | Painted       | Artists Studio    |
| Watercolour       | `watercolour`     | Painted       | Artists Studio    |
| Victorian         | `victorian`       | Another Time  | Artists Studio †  |
| Elizabethan       | `elizabethan`     | Another Time  | Artists Studio †  |
| Persian Court     | `persian_court`   | Another Time  | Artists Studio †  |
| Deco Twenties     | `deco_twenties`   | Another Time  | Artists Studio †  |
| Samurai           | `samurai`         | Another Time  | Artists Studio †  |
| Art Deco          | `art_deco`        | Another Time  | Artists Studio    |
| Clown             | `clown`           | Make Believe  | Toys †            |
| Sea Glass         | `sea_glass`       | Make Believe  | Elemental         |
| Action Figure     | `action_figure`   | Make Believe  | Toys              |
| Designer Vinyl    | `designer_vinyl`  | Make Believe  | Toys              |
| Ice & Frost       | `ice`             | Make Believe  | Elemental         |
| Neon              | `neon`            | Make Believe  | Elemental †       |
| Retro Robot       | `retro_robot`     | Make Believe  | Toys              |
| Clockwork         | `clockwork`       | Make Believe  | Toys              |

**Groups — complete mapping**

Current silos: Toys, Portrait Collections, Crafted Collections, Sculpted, Material Magic, Made by Hand, The Artist’s Studio, and Curiosities—**6 effects each**.

Exact names and IDs come from the [current Groups registry (line 30)]\(E:/Dev/\_release/liten-release/public/groups-registry.js:30); grouping matches the [emitter’s ROOMS table (line 58)]\(E:/Dev/\_release/liten-release/scripts/emit-groups-registry.js:58).

| Exact effect name        | ID                     | Current silo         | Proposed category |
| ------------------------ | ---------------------- | -------------------- | ----------------- |
| Marionettes              | `marionettes`          | Toys                 | Toys              |
| Nesting Dolls            | `nesting_dolls`        | Toys                 | Toys              |
| Paper Puppets            | `paper_puppets`        | Toys                 | Toys              |
| Tin Wind-Ups             | `tin_windup`           | Toys                 | Toys              |
| Action Figures           | `action_figures`       | Toys                 | Toys              |
| Designer Vinyl           | `designer_vinyl`       | Toys                 | Toys              |
| Art Nouveau              | `art_nouveau_faces`    | Portrait Collections | Artists Studio    |
| Charcoal Portraits       | `charcoal_faces`       | Portrait Collections | Artists Studio    |
| Colored Pencil Portraits | `colored_pencil_faces` | Portrait Collections | Artists Studio    |
| Oil Impasto              | `impasto_faces`        | Portrait Collections | Artists Studio    |
| Impressionist Portraits  | `impressionist_faces`  | Portrait Collections | Artists Studio    |
| Watercolor Portraits     | `watercolor_faces`     | Portrait Collections | Artists Studio    |
| Layered Paper Portraits  | `layered_paper_faces`  | Crafted Collections  | Artists Studio    |
| Mosaic                   | `mosaic_faces`         | Crafted Collections  | Artists Studio †  |
| Stained Glass            | `stained_glass_faces`  | Crafted Collections  | Elemental †       |
| Ukiyo-e Portraits        | `ukiyo_faces`          | Crafted Collections  | Artists Studio    |
| Family Mosaic            | `family_mosaic`        | Crafted Collections  | Artists Studio †  |
| Layered Paper            | `layered_paper`        | Crafted Collections  | Artists Studio    |
| Bronze                   | `bronze`               | Sculpted             | Elemental         |
| Gold                     | `gold`                 | Sculpted             | Elemental         |
| Silver                   | `silver`               | Sculpted             | Elemental         |
| Jade                     | `jade`                 | Sculpted             | Elemental         |
| Stone                    | `stone`                | Sculpted             | Elemental         |
| Lichen Granite           | `lichen_granite`       | Sculpted             | Elemental         |
| Frost & Ice              | `ice`                  | Material Magic       | Elemental         |
| Sea Glass                | `sea_glass`            | Material Magic       | Elemental         |
| Porcelain                | `porcelain`            | Material Magic       | Elemental         |
| Wax                      | `wax`                  | Material Magic       | Elemental         |
| Chocolate                | `chocolate`            | Material Magic       | Elemental         |
| Petal Sculpture          | `petal`                | Material Magic       | Elemental         |
| Carved                   | `carved`               | Made by Hand         | Elemental         |
| Quilted                  | `quilted`              | Made by Hand         | Artists Studio    |
| Origami                  | `origami`              | Made by Hand         | Artists Studio    |
| Plushy                   | `plushy`               | Made by Hand         | Toys              |
| Stained Glass            | `stained_glass`        | Made by Hand         | Elemental †       |
| Sheet Music              | `sheet_music`          | Made by Hand         | Artists Studio    |
| Art Nouveau              | `art_nouveau`          | The Artist's Studio  | Artists Studio    |
| Impressionist            | `impressionist`        | The Artist's Studio  | Artists Studio    |
| Watercolor               | `watercolor`           | The Artist's Studio  | Artists Studio    |
| Linocut                  | `linocut`              | The Artist's Studio  | Artists Studio    |
| Ukiyo-e                  | `ukiyo_e`              | The Artist's Studio  | Artists Studio    |
| Colored Pencil           | `colored_pencil`       | The Artist's Studio  | Artists Studio    |
| Art Deco                 | `art_deco`             | Curiosities          | Artists Studio    |
| Balloon                  | `balloon`              | Curiosities          | Toys †            |
| Clockwork                | `clockwork`            | Curiosities          | Toys              |
| Driftwood & Resin        | `driftwood_resin`      | Curiosities          | Elemental         |
| Neon                     | `neon`                 | Curiosities          | Elemental †       |
| Atomic-Age Robot         | `retro_robot`          | Curiosities          | Toys              |

**Inactive entries and variants**

Portraits contains **70 registry rows**, comprising **59 selectable base effects, 7 active gender variants, and 4 inactive entries**.

These four are excluded by the live-only gallery filter:

| Series    | Exact name        | ID                | Current silo     | Current status                       |
| --------- | ----------------- | ----------------- | ---------------- | ------------------------------------ |
| Portraits | Petrified Wood    | `petrified_wood`  | Earth & Ore      | `todo`; explicitly marked retired    |
| Portraits | Cast Glass        | `cast_glass`      | Light & Glass    | `todo`; explicitly marked retired    |
| Portraits | Driftwood & Resin | `driftwood_resin` | The Living World | `todo`; explicitly marked retired    |
| Portraits | Beaded            | `beaded`          | Made by Hand     | `todo`; body removed, not selectable |

Sources: [Petrified Wood (line 114)]\(E:/Dev/\_release/liten-release/lib/v1/portraits/effect-registry.ts:114), [Cast Glass (line 117)]\(E:/Dev/\_release/liten-release/lib/v1/portraits/effect-registry.ts:117), [Driftwood & Resin (line 126)]\(E:/Dev/\_release/liten-release/lib/v1/portraits/effect-registry.ts:126), [Beaded (line 140)]\(E:/Dev/\_release/liten-release/lib/v1/portraits/effect-registry.ts:140).

These seven active variants sit behind their corresponding Portraits tiles. They are **not seven additional gallery choices**. All currently belong to **Another Age** and would follow their parent effect into **Ages Past**:

| Exact variant name  | Variant ID            | Parent effect ID |
| ------------------- | --------------------- | ---------------- |
| Victorian Woman     | `victorian_woman`     | `victorian`      |
| Renaissance Woman   | `renaissance_woman`   | `renaissance`    |
| Persian Court Woman | `persian_court_woman` | `persian_court`  |
| Wild West Woman     | `wild_west_woman`     | `wild_west`      |
| Deco Twenties Woman | `deco_twenties_woman` | `deco_twenties`  |
| Samurai Woman       | `samurai_woman`       | `samurai`        |
| Elizabethan Woman   | `elizabethan_woman`   | `elizabethan`    |

Source: [variant definitions (line 179)]\(E:/Dev/\_release/liten-release/lib/v1/portraits/effect-registry.ts:179) and [gallery collapsing rule (line 4598)]\(E:/Dev/\_release/liten-release/public/discovery-consolidated-draft.html:4598).

Pets and Groups have **no inactive rows or gender-variant entries in their current active registries**. Groups’ current registry notes that its former costume effects are gone; they are not counted or reconstructed from historical lists.

**Duplicates and mismatches**

- **No duplicate IDs within any series.** The same ID occurring in different series is not a duplicate catalog entry.
- **Groups has two repeated display names:** “Art Nouveau” (`art_nouveau_faces`, `art_nouveau`) and “Stained Glass” (`stained_glass_faces`, `stained_glass`). These are distinct selectable effects: the `_faces` versions use individual-photo portrait-panel compositions; the other versions use a group photo. Both remain in the mapping.
- **Bronze versus Reclaimed Bronze:** both remain active Portraits effects. The current source itself flags possible visual overlap. I have not treated that note as authority to remove either. [Source (line 113)]\(E:/Dev/\_release/liten-release/lib/v1/portraits/effect-registry.ts:113)
- **Portraits has a stale embedded fallback.** If the external registry fails to load, the fallback contains only **55 selectable base effects**, missing Marionettes, Nesting Dolls, Tin Wind-Ups, and Paper Puppets. It also retains older silo assignments for four toy effects. The normal public registry loads successfully and supplies the audited **59**. [Fallback guard and source (line 3736)]\(E:/Dev/\_release/liten-release/public/discovery-consolidated-draft.html:3736)
- **Older counts in comments are inaccurate.** Pets’ filename says “35” and its public header says “34,” but the current engine, public registry, and discovery JSON all contain **36**. Similar Portraits comments quote older counts.
- **Groups’ curated list is not another silo.** Its ten entries are a cross-cutting recommendation subset of the same 48 effects, not additional effects. [Source (line 108)]\(E:/Dev/\_release/liten-release/scripts/emit-groups-registry.js:108)

**Placements requiring your decision**

1. **Pets’ historical effects:** Victorian, Elizabethan, Persian Court, Deco Twenties, and Samurai do not fit naturally into the three proposed Pets categories. I provisionally placed them in **Artists Studio**, since Pets has no Ages Past category.
2. **Portraits’ fantasy effects:** Magic Energy, Dragon Skin, Forest Guardian, and Starfield provisionally enter **Elemental**. That requires Elemental to include fantasy and energy transformations.
3. **Glass, mosaic, and neon:** the proposal places Stained Glass and Neon in **Elemental**, but Mosaic in **Artists Studio**. This distinguishes material/light transformations from an assembled-art technique; either interpretation could reasonably change.
4. **Balloon and Clown:** provisionally **Toys**, although they are less direct fits than dolls and figures.
5. **Daguerreotype:** provisionally **Artists Studio** as a photographic technique; **Ages Past** is also reasonable.

**Requested Toys families**

All available requested families are assigned to Toys. Pets currently has **no Marionettes, Tin Wind-Ups, or Nesting Dolls** entry.

There is no effect literally named “Retro Future.” The existing corresponding robot entries are preserved unchanged:

- Portraits: **Atomic Age Robot** — `retro_robot`
- Pets: **Retro Robot** — `retro_robot`
- Groups: **Atomic-Age Robot** — `retro_robot`

Likewise, the current labels are **Plushy**, **Action Figure/Action Figures**, and **Vinyl Figure/Designer Vinyl**—not renamed versions of those effects.

**Verification:** Portraits **59 = 59**, Pets **36 = 36**, Groups **48 = 48**. No files, registries, data, or configuration were changed; nothing was generated, committed, or deployed.

8:46 PM