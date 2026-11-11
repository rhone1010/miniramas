// lib/v1/portraits/portraits-bodies.ts
//
// ─────────────────────────────────────────────────────────────────────────────
// CENG-OWNED. THE PROMPT BODIES.
//
// Every body here is WHOLE. It carries its own framing, background, lighting,
// likeness and idealization language. Nothing is prepended, appended or
// composed at request time — what is written here is what NB2 receives.
//
// That is deliberate. Each body was written and shot as a single paragraph
// against real source images. Wrapping it in a universal block stack would
// ship a prompt that differs from the one that was tested.
//
// Consequences:
//   · no framingBlock, no CRAFT_PERSONALITY, no HUE_LOCK, no STUDIO_DIRECTIVES
//   · no universal tail — the §1.3 idealize language is already inside each body
//   · no outpaint, no Pass 2 — those stages were removed 2026-08-01
//
// Retires: EXPERIMENTAL_EFFECTS in portraits-experimental.ts (Portraits-only,
// nothing else imported it) and the MATERIAL_PHRASE / ARTISTS_BLOCKS split.
//
// After editing here, update `body` in effect-registry.ts ('authored' -> 'live')
// and run: node scripts/emit-effect-registry.js
// ─────────────────────────────────────────────────────────────────────────────

export interface EffectBody {
  /** snake_case. Must match the id in effect-registry.ts EXACTLY. */
  id:     string
  /** The complete NB2 prompt. Sent verbatim. */
  body:   string
  /** Negative constraints. Appended by the caller as a separate field, or
   *  concatenated — see buildEffectPrompt below. null where none was written. */
  avoid:  string | null
}

export const EFFECT_BODIES: Record<string, EffectBody> = {

  // ── TEN BODIES REWRITTEN BY RICH, 2026-08-21 ─────────────────────
  //
  //   ebony  iron  sea_glass  plushy  retro_robot  persian_court
  //   polished_gold  pencil_sketch  charcoal_chalk  ice
  //
  // Plus impressionist earlier the same day. Every one was shot in a
  // browser against his own photograph and approved on the render BEFORE
  // it was installed - none of these is a theory.
  //
  // These eleven replaced the ten that failed a twenty-effect gated run
  // that morning, where the faults were a vanished or invented beard,
  // premature grey, a slimmed or heavier face, and ten years of age
  // arriving unasked.
  //
  // WHAT THEY HAVE IN COMMON, AND IT IS THE FINDING OF THE DAY:
  // the likeness language sits INSIDE the material paragraph as one of
  // the material instructions - "Preserve the subject's likeness, face
  // shape ... and exact hairstyle, length and direction" - rather than
  // appended after the body as a correction.
  //
  // The opposite was tried at length first: a shared identity block
  // appended to twenty bodies, four drafts of it. Each draft fixed one
  // fault and caused another. Naming the beard produced a full grey
  // beard; naming age aged him a decade; and by the fourth draft the
  // block was long enough that NB2 rendered a face and treated the
  // material as decoration - plushy came back with no fabric at all.
  // Those drafts are inert files on H: and nothing from them shipped.
  //
  // A block that arrives last reads as the brief. Likeness has to be part
  // of the brief, not a note stapled to the back of it.
  //
  // Several also name what NOT to do in the subject's own words - "do not
  // prematurely gray", "DO NOT INCREASE WEIGHT", "do not invent hair" -
  // aimed at the specific fault that effect showed. That is why they are
  // not uniform, and they should not be made uniform.


  // ── THE ARM-AND-HAND CLAUSE IS GONE. 2026-08-21. ──────────────────
  //
  // "An arm or hand appears only when it is touching the body - under the
  // chin, resting on the head, at the collar" was carried by 53 bodies,
  // with a 54th wording it slightly differently.
  //
  // Rich, 21 August: it confuses NB2. It was written to stop floating
  // disembodied hands, but naming three placements reads as an invitation
  // to use one - and a chin-stroking pose arrived in renders that had no
  // reason for a hand in frame at all. See retro_robot on 21 August, which
  // put a fist under the chin across four attempts.
  //
  // Same failure as the likeness work of the same afternoon: a clause that
  // names a thing gets that thing rendered, whichever way the sentence is
  // pointing.
  //
  // The held-objects sentence before it STAYS - it names things to exclude
  // and it has never misfired.
  //
  // If floating hands come back, the replacement is a negative in the avoid
  // field, not a placement rule in the body.


  // ── EARTH & ORE ─────────────────────────────────────────────────

  ebony: {
    id:    'ebony',
    body:  `The subject is carved from a single slab of ebony — dense black heartwood, polished to a deep lustre where the figure is cut, with fine grain running through it. Along one shoulder and down one side the slab keeps its natural live edge: rough pale bark and raw sapwood, unhewn, exactly as the tree grew. The transition is abrupt, a chisel line between polished black and raw edge. The figure and the live edge are one continuous piece of timber — not a carving standing on a separate log, block or plinth. The face and figure are carved smooth and clean; the grain runs in its own natural pattern across broad planes and does not follow the face's own lines. Hair keeps its real length and silhouette, carved in flowing ebony with deep separations catching light. The garment carries through in the same wood. No skin, no real hair. Frame from mid-chest to the top of the head. Face should occupy 30% of the image. She faces us naturally, head upright, with both eyes clearly visible. Idealized and beautiful. Photographic — a real object photographed in real light, not an illustration. Background: a woodworker's shop at dusk — a bench, hand planes, curls of shaving, warm low light, heavily out of focus. Keep permanent structure: lines, scars and the natural asymmetry of the face. Add nothing that is not in the source. Never reshape, enlarge eyes, correct asymmetry or de-age. 
Do not over smooth the hair. keep the hair organic and alive. represent the hairline, style and shape accurately. The likeness is essential. Maintain micro facial gestures, imperfections, changes in symmetry. all the characteristics that make this person this person. The hair should be organically faithful in messy or organized condition.`,
    avoid: `Avoid a finished bust set on top of a log or stump base. Avoid a uniform polished block with no raw edge. Avoid brown or grey wood — the heartwood is deep black. Avoid grain crossing the eyes, nose or mouth.`,
  },
  // ebony: supersedes old ebony body
  // ebony: Live-edge rewrite. Closes §9 item 6.

  iron: {
    id:    'iron',
    body:  `Rebuild the subject as a **hand-forged iron sculpture**. Deep charcoal-black iron with subtle warm gunmetal sheen. Every surface shows **irregular hammer facets, forge marks and hand-worked texture**, with burnished gunmetal catching raised planes of the brow, cheekbones, nose, lips and hair. Dark oxide patina settles naturally into creases, recesses and undercuts. **No bronze tones and no orange rust.**
Preserve the subject's **exact likeness, facial structure, age, asymmetry, scars, lines and distinctive features.** Do not beautify, de-age, enlarge the eyes or correct asymmetry. Maintain the **exact hairstyle, length, direction and volume**, translated into individually forged ridges and masses of iron. The original garment is faithfully retained and forged in the same iron.
Frame closely from the upper chest to the top of the head, facing us naturally with both eyes clearly visible. Her head occupies roughly 30% of the image height. Only a suggestion of the walnut plinth is visible below; the sculpture, not the room, dominates the photograph. Soft directional key light creates burnished highlights and clean separation beneath the jaw.
Set the sculpture in an **opulent two-story great room**, heavily blurred behind it: open timber beams, tall windows and skylights, a wooden spiral staircase rising to a balcony. Golden-hour side light creates subtle volumetric rays through atmospheric dust. Shallow depth of field keeps the iron sculpture dominant.
No added objects. No held objects, eyewear or watches. Worn necklaces, earrings and piercings are fine. Show a hand or arm only when touching the body.`,
    avoid: `**Avoid:** bronze, polished cast metal, smooth surfaces, chrome, silver, orange rust, generic statue features, altered hairstyle or facial idealization.`,
  },
  // iron: Pre-07-03 engine body CONFIRMED GOOD 08-01. Stale-engine list is now EMPTY.

  // petrified_wood: RETIRED 2026-09-15 by Rich.

  stone: {
    id:    'stone',
    body:  `make the subject into a realistic carved Taj Mahal quartzite sculpture — warm ivory-to-honey stone with soft translucent depth and fine gold-brown veining. Roughly a sixth of the piece is still raw quarry stone — irregular grey mottled rock with a fractured, unhewn face — running along the bottom edge and up the right side to about halfway, so the carved figure reads as emerging from the block it was cut from. The transition is abrupt, a chisel line between finished and raw. Nothing stands behind the figure — no slab, wall or backing panel; the sculpture is free-standing against the background. Subtle subsurface scattering: light diffuses just beneath the polished surface, warming the thinnest sections softly. The scattering stays pale and stone-toned — never orange, never a bright glow, and the ears do not light up. Hard directional key light from the upper left with deep shadow across the right half of the face and strong falloff. Professional magazine-cover photography. No letters, no plaque. The face is carved in the cleanest part of the matrix — smooth, evenly toned, no veining crossing the eyes, nose or mouth. Concentrate veining in the garment and shoulders. The entire sculpture is quartzite — no other materials, no real skin, hair or nails. Frame the sculpture closely from the upper chest to the top of the head, facing us naturally with both eyes clearly visible. Her head occupies roughly 30% of the image height. The raw quarry stone remains visible along the lower and right edge of the sculpture without pulling the camera away from the face. The subject's own garment carries through in the same material. Flattering soft key light, shadow separating jaw from neck. Clear the skin — blemishes, spots and blotchiness go. Keep permanent structure: lines, scars and the natural asymmetry of the face. Add nothing that is not in the source. Never reshape, enlarge eyes, correct asymmetry or de-age. Background: a conservatory at dusk — cast-iron ribs, rain on glass, cool green light, heavily out of focus. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.
The likeness is essential. Maintain micro facial gestures, imperfections, changes in symmetry. all the characteristics that make this person this person. The hair should be organically faithful in messy or organized condition.`,
    avoid: null,
  },
  // stone: supersedes 07-29 ref version. Label is Quartzite; engine id is `stone`.
  // stone: key renamed 08-02 — was `quartzite`, which meant hasBody('stone') returned false.


  // ── LIGHT & GLASS ───────────────────────────────────────────────

  // cast_glass: RETIRED 2026-09-15 by Rich.  // cast_glass: Closes §9 item 8 (cast_glass IN). SSS removed deliberately — it read as flesh. Closed mouth is required: carved teeth in translucent material read as a skull.

  // ── NEW EFFECTS ADDED 2026-09-15 by Rich ──────────────────────────
  action_figure: {
    id:    'action_figure',
    body:  `Transform the subject into a premium highly detailed collectible action figure, clearly a manufactured physical toy while preserving an immediately recognizable likeness. put the figure in a dramatic pose. NO TEXT. camera foreshortening, kinetic energy captured as physical 3d materials

Use the subtle eye of a skilled character sculptor: preserve the distinctive proportions, expression, age, asymmetries and features that make this person recognizable. Slightly simplify and stylize the anatomy into a high-end 1:6 scale figure without becoming cartoonish.

Show realistic molded and painted materials: finely sculpted face and hair, subtle paint variation, articulated neck, shoulders, elbows and wrists, with discreet visible joints. Recreate the subject's clothing as miniature fabric or finely molded costume materials appropriate to the original garment.

Photograph the figure standing in a premium collector display setting, from head to pants, with enough surrounding space to clearly establish its small physical scale. Include a tasteful display base and heavily blurred hints of a collectible shop.

Use beautiful product photography with soft directional light, realistic reflections and shallow depth of field. The figure should feel tangible enough to pick up: exquisitely manufactured, slightly stylized, and unmistakably this person.`,
    avoid: `Avoid Funko proportions, giant heads, cartoon faces, dolls, mannequins or human-looking skin. Avoid turning the result into a normal photograph of the person. Avoid extreme muscularity or superhero styling unless present in the source. Avoid text, logos, weapons or invented accessories. Preserve age and likeness.`,
  },
  designer_vinyl: {
    id:    'designer_vinyl',
    body:  `Transform the subject into a premium limited-edition designer vinyl art figure. The result is a real manufactured collectible toy, photographed as a physical object.

Preserve an unmistakable likeness through intelligent simplification and gentle caricature. Give the figure a moderately oversized sculpted head, compact body, short simplified limbs and confident toy-like proportions. Emphasize the distinctive face shape, hairstyle, expression, asymmetries and features that make this particular person recognizable rather than creating a generic cute character.

The entire figure is beautifully molded vinyl with smooth sculptural geometry and subtle seams. Translate the face into clean dimensional forms: sculpted brow, nose, cheeks, jaw, ears and mouth, with inset glossy eyes. Hair becomes a single beautifully sculpted mass broken into broad graphic locks and planes. Skin is painted matte vinyl, not human skin.

Translate the subject's clothing into simplified molded forms while preserving its recognizable colors, shapes and character. Small details can be sharply painted or molded into the surface.

Show the complete figure standing on a simple collectible display base on a designer toy shop countertop. Behind it is a sophisticated contemporary art-toy boutique with shelves of colorful collectible figures, softly blurred into the background.

Use beautiful high-end product photography, shallow depth of field and soft directional light that reveals the curves, molded geometry and subtle sheen of the vinyl. Leave generous space around the figure and make its small physical scale immediately apparent.

The result should feel like an expensive numbered art toy created by an accomplished character designer and sculptor, playful, beautifully made and unmistakably the subject. NO TEXT.`,
    avoid: `Avoid Funko-style extreme proportions, giant square heads, bobbleheads, plush materials, realistic human skin, realistic hair, dolls, action-figure joints, superhero bodies, cheap plastic, generic cartoon faces, text, logos or packaging.`,
  },
  mosaic_portrait: {
    id:    'mosaic_portrait',
    body:  `Transform the subject into an extraordinary dimensional mosaic portrait. Preserve a strong recognizable likeness, expression and natural proportions.

Construct the portrait from thousands of irregular pieces of colored glass, glazed ceramic and stone. Use larger expressive fragments through the clothing and surrounding areas, becoming much finer and more intricate across the face, eyes and mouth to preserve likeness.

Let the colors originate from the source photograph and expand into a rich artistic palette. Use translucent jewel-like glass, varied ceramic surfaces, occasional gold tesserae and beautiful irregular grout lines.

Frame from the upper chest through the complete head with generous space around the subject. Grazing gallery light reveals the physical depth, uneven surfaces, glass reflections and handcrafted character of the mosaic.

The result is a sophisticated one-of-a-kind mosaic artwork, richly detailed, tactile and unmistakably the source person. NO TEXT.`,
    avoid: `Avoid flat printed mosaic, regular square tiles, pixel art, uniform tile sizes, thick grout, generic face or loss of likeness.`,
  },

  marionettes_portrait: {
    id:    'marionettes_portrait',
    body:  `Transform the person into an exquisite handcrafted wooden marionette, preserving recognizable facial likeness, age, hairstyle, clothing, and proportions. NO TEXT.

Render the person as a masterfully carved and hand-painted wooden puppet with an expressive sculpted face, articulated wooden limbs, delicate joints, and fine strings extending upward to a traditional wooden control bar. Recreate the clothing in beautifully tailored miniature fabrics with authentic folds and textures.

Arrange the character in a lively, natural pose within an enchanting vintage puppet theater. Create a richly detailed theatrical backdrop with layered painted scenery, ornate curtains, and handcrafted stage elements.

Show the character full-body, occupying roughly 75% of the image height. Fill the frame with the theatrical world, emphasizing physical depth and craftsmanship.

Museum-quality marionette artistry, warm theatrical lighting, rich colors, intricate wood grain, and exceptional tactile detail.`,
    avoid: `Avoid cartoon faces, plastic dolls, realistic human skin, tangled strings, exaggerated proportions, cropped figures, distorted likeness, modern stages, or text.`,
  },

  nesting_dolls_portrait: {
    id:    'nesting_dolls_portrait',
    body:  `Transform the person into an exquisite handcrafted Russian nesting doll, preserving recognizable facial likeness, age, hairstyle, expression, and clothing. NO TEXT.

Render the person as a beautifully turned wooden matryoshka doll with a traditional rounded silhouette, delicately hand-painted portrait, intricate decorative patterns, glossy lacquer, and subtle natural wood grain. Adapt the original clothing into richly detailed painted designs following the doll's curved surface.

Present a single complete nesting doll with its upper shell lifted slightly to reveal the hollow wooden interior and authentic nesting construction.

Create a charming setting inspired by traditional Russian folk art, with layered floral ornamentation, carved wooden surfaces, and warm decorative details.

Premium artisan craftsmanship, sophisticated colors, delicate brushwork, beautiful directional lighting, and exceptional tactile realism.`,
    avoid: `Avoid cartoon faces, plastic materials, realistic human bodies, generic facial features, additional people or dolls, distorted likeness, packaging, or text.`,
  },

  paper_puppets_portrait: {
    id:    'paper_puppets_portrait',
    body:  `Transform the person into an exquisite articulated paper puppet within a richly layered 3D paper-cut landscape, crafted by a master paper artist. NO TEXT.

Preserve recognizable facial likeness, age, expression, hairstyle, clothing, and proportions. Render a full-body character with overlapping paper limbs connected by small antique brass rivets at shoulders, elbows, hips, and knees. Face and hair feature delicate layered paper construction, visible cut edges, and subtle dimensional contours.

Create a charming outdoor scene with a house, leafy tree, hedges, mailbox, and sculpted clouds against a blue sky. Every element is handcrafted from premium textured papers with intricate cutwork, embossed details, dimensional layering, and natural shadows.

The character dominates the foreground, occupying roughly 75% of the image height. The composition fills the frame edge to edge, viewed straight on with convincing physical depth.

Museum-quality craftsmanship, sophisticated colors, beautiful directional lighting, and exceptional tactile detail.`,
    avoid: `Avoid cartoon styling, flat illustration, sculpted figurine faces, plastic materials, shadow boxes, frames, cropped figures, distorted likeness, or text.`,
  },

  tin_windup_portrait: {
    id:    'tin_windup_portrait',
    body:  `Transform the person into an exquisite early 1900s lithographed tin wind-up toy, preserving recognizable facial likeness, age, hairstyle, clothing, and proportions. NO TEXT.

Render the person as a beautifully manufactured antique mechanical toy with a stamped sheet-metal body, colorful lithographed surfaces, folded seams, tiny rivets, articulated limbs, and a visible brass winding key. Capture the charm of rare Edwardian-era clockwork collectibles with an expressive pose and authentic period craftsmanship.

Create a whimsical turn-of-the-century streetscape behind the figure, constructed entirely from dimensional cutout tin buildings, storefronts, streetlamps, trees, and decorative architectural details. Layer the metal scenery to create convincing theatrical depth.

Arrange the figure prominently in the foreground, full-body and occupying roughly 75% of the image height. Fill the frame edge to edge, viewed straight on.

Museum-quality antique toy craftsmanship, rich enamel colors, subtle patina, intricate lithographic detailing, beautiful directional lighting, and tangible metallic surfaces.`,
    avoid: `Avoid modern robots, plastic toys, cartoon faces, oversized heads, excessive rust, realistic human skin, display cases, frames, cropped figures, distorted likeness, or text.`,
  },

  ice: {
    id:    'ice',
    body:  `Transform the entire clothed figure into a softly sculpted form of dense snow and translucent ice, with milky crystalline depth, compacted snowy surfaces, soft frost and occasional clearer icy edges. Increase opacity and softness so the facial structure is beautifully defined rather than glass-like; preserve the subject's likeness precisely with no visible skin. Frame her from the upper chest to the top of the head, facing us naturally with her head upright and both eyes clearly visible. Her head occupies roughly 30% of the image height. Set against an icy cliff with hanging icicles, deep blue glacial shadows and a snow-covered edge catching warm sunlight; golden light falls across one side of the sculpture while cold blue-white light shapes the other, creating a dramatic warm/cool contrast. The subject's own garment carries through in the same material. Keep a clear catchlight in the eyes. Keep permanent structure: lines, scars and the natural asymmetry of the face. Add nothing that is not in the source. Never reshape, enlarge eyes, correct asymmetry or de-age. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings. No real eye color.`,
    avoid: null,
  },
  // ice: supersedes 07-29 authored version


  // ── PRINT & PATTERN ─────────────────────────────────────────────

  art_deco: {
    id:    'art_deco',
    body:  `Redraw the subject as a 1920s Art Deco  3D sculpture with strong bilateral symmetry, crisp geometry and hard-edged colour. The face is simplified into clean planes with a single sharp shadow edge, but those planes follow THIS person's brow, cheekbones, nose and jaw - the simplification is in the rendering, never in the underlying face. Likeness is essential: keep the shape and character of the subject's face, their micro gestures and the set of their mouth. Keep the subject's hairline, hairstyle, length and direction exactly as photographed and do not invent hair they do not have; the hair becomes a bold sculptural shape in flat black or gold, but it is their hair, stylised. Do not add weight and do not age the subject.
THE SYMMETRY IS A STYLE OF DRAWING, NOT A CHANGE TO THE SUBJECT'S FACE. Art Deco's bilateral symmetry applies to the panel, the motifs and the framing. Their own natural asymmetry stays.
Stepped chevron and sunburst motifs radiate behind the head; fluted vertical lines frame the panel. A luxe restrained palette - black, cream, deep jade and gold leaf, with chrome accents tracing the key lines. Elegant, confident, machine-age. Frame the subject as a close upper-body portrait, facing us directly, with their head roughly 30% of the image height and the eyes around the upper third. No lettering or text. No held objects - no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: `Avoid photographic rendering, organic curves, three-dimensional shading, a relief or sculpture, or garish colour. Avoid a symmetrical generic Deco face - the symmetry belongs to the panel, not to the subject.`,
  },
  // art_deco: NEW to Portraits. Ported from Houses curiosities.

  art_nouveau: {
    id:    'art_nouveau',
    body:  `Redraw the subject as an Art Nouveau poster in the manner of Mucha - flat decorative illustration, not a photograph and not a sculpture. Confident dark outlines of even weight describe the face, hair and garment, and those outlines follow THIS person's own brow, nose, mouth and jaw. The ornament is around the subject, never instead of them.
The likeness is essential. Maintain micro facial gestures, imperfections, changes in symmetry. all the characteristics that make this person this person. The hair should be organically faithful in messy or organized condition.
Behind the head, a large circular halo motif filled with stylised flowers and whiplash vine linework. A decorative border frames the panel. Elegant, graphic, ornamental. Frame the subject from the upper chest to the top of the head, facing us directly with their head upright and both eyes clearly visible. Their head occupies roughly 30% of the image height. No lettering or text anywhere. No held objects - no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: `Avoid photographic rendering, three-dimensional shading or realistic light. Avoid a sculpture - this is a flat drawn panel. Avoid lettering, type or signage. Avoid losing the likeness to generic Art Nouveau features.`,
  },
  // art_nouveau: Rich's addition 'Dont create hair that doesnt exist' is the fix — the halo motif was inviting invented hair.

  cubism: {
    id:    'cubism',
    body:  `Redraw the subject as an analytical cubist portrait — the head and shoulders fractured into faceted planes showing the face from several viewpoints at once, profile and full-face folded into one shifting surface. Every feature still appears somewhere: both eyes, the nose, the mouth, the jawline, the hair — recombined across the planes rather than erased. Confident charcoal edges outline each facet. A restrained Braque palette of warm ochre, muted grey-green, umber and soft tan, light and shadow shifting independently across the planes. Likeness survives in the features and their character, not in a single viewpoint. Frame from mid-chest to the top of the head. No lettering. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: `Avoid dropping any feature, a single photorealistic viewpoint, garish colour, or smooth untextured surfaces.`,
  },
  // cubism: NEW to Portraits. Ported from Houses curiosities.

  daguerreotype: {
    id:    'daguerreotype',
    body:  `Render the subject as an 1840s daguerreotype on a polished silvered copper plate — delicate silvery monochrome, ghostly and precise, tones shifting toward negative where the mirror surface catches light. The sitter is THIS man. Likeness is essential: keep the shape and character of his face, his natural asymmetry, and the small particulars of his expression.

DO NOT MIRROR, FLIP OR LATERALLY REVERSE THE FACE. A real daguerreotype plate reverses its sitter; this one must not. Every feature stays on the side it is on in the photograph — the same eye higher, the same side of the mouth lifted, the same parting in the hair. This is the single most important instruction here.

Keep his hairline, hairstyle, length and direction, dressed to the period but not replaced by it, and do not prematurely grey him. Do not add weight and do not age him.

Fine sharpness across the face, faint tarnish bloom creeping in from the edges, a hairline scratch or two in the silver. Period dress: a dark coat and high collar. Behind the sitter, a painted studio backdrop of the era — a soft-focus classical column, a swagged drape, a distant painted landscape, all pale and slightly out of register. Still, formal, unsmiling — the long exposure holds him. The plate fills the frame with only a narrow brass mat at its edge.

Frame the sitter from the stomach to the top of the head, facing the camera directly with both eyes clearly visible. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: `Avoid modern colour, clean digital sharpness without the silver's tonal shift, a flat paper print, a smile, or a thick decorative case. Avoid a mirrored or laterally reversed face.`,
  },
  // daguerreotype: NEW to Portraits. Ported from Houses curiosities. Case still appears despite the avoid; locked as shot.

  pencil_sketch: {
    id:    'pencil_sketch',
    body:  `A solid sculpted bust of the subject carved entirely from graphite — soft pencil-lead grey with a burnished sheen, the surface worked in visible pencil strokes that wrap the form: crosshatching in the recesses, broad shading across the planes, edges softly smudged. Eyes and lips are graphite. Hair keeps its real length and silhouette in long directional strokes. No skin, no real hair. The garment carries through in the same material. Frame from mid-chest to the top of the head. The subject faces us naturally, head upright, with both eyes clearly visible. A real object standing in real light, casting its own shadow. Likeness is critical. Keep permanent structure: lines, scars and the natural asymmetry of the face. Never reshape, enlarge eyes, correct asymmetry or de-age. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings. Likeness is essential. maintain expression, micro gestures, imperfections. do not introduce body imperfections. Do not modify body or head shape.
Do not change the hairline, shape or style.
Do not lighten or darken the hair color
Set in a **beautiful old-world artist's atelier**, heavily blurred: aged timber, plaster walls, antique easels, stacked canvases, pinned charcoal studies and drawing tools beneath a huge ribbed iron-and-glass skylight. Soft directional daylight reveals charcoal texture, chalk buildup and airborne dust. Atmospheric, romantic, shallow depth of field.`,
    avoid: null,
  },
  // pencil_sketch: REWRITTEN 08-03 by Rich. Solid graphite bust, no paper.
  // Supersedes the 08-02 emerging-from-the-page body, which produced a
  // duplicated face and a reaching arm. Plates reshot 08-03.
  // The atelier below is the house studio for the whole Artists Gallery silo.

  ukiyo_e: {
    id:    'ukiyo_e',
    body:  `Redraw the subject as a Japanese ukiyo-e woodblock as a sculpture, fully 3D as if the surfaces of paper were turned into solid shape with volume - confident dark key-block outlines, the faint woodgrain of the block pressed into the ink. Build the print from many separate blocks: fine carved line describes the folds and pattern of the garment, the individual strands at the hairline, the shape of the ear, the crease of the eyelid. The garment carries a printed textile pattern - small repeating motif in a second colour, seams and folds drawn in line. A restrained palette of soft indigo, ochre, rose and cream paper showing through, with visible registration where colours meet. Behind, a graded bokashi sky, a stylised cloud band, a blossoming branch reaching in from one edge, distant hills in flat blue. A small red seal at a corner.
The likeness is essential. Maintain micro facial gestures, imperfections, changes in symmetry. all the characteristics that make this person this person. The hair should be organically faithful in messy or organized condition.`,
    avoid: `Avoid photographic rendering, gradients within colour areas, Western shading, or a sculpture. This is a flat printed sheet.`,
  },
  // ukiyo_e: NEW to Portraits. Ported from lib/v1/houses/houses-curiosities.ts.


  // ── THE ARTISTS GALLERY ─────────────────────────────────────────

  impressionist: {
    id:    'impressionist',
    body:  `Rebuild the subject as a **three-dimensional sculptural bust made entirely from thick Impressionist oil paint**, standing physically in the room. Face, hair, neck, clothing and shoulders are formed from heavy palette-knife impasto: broad slabs, ridges and lifted strokes with real depth, hard edges and tiny cast shadows.
**Preserve the subject's likeness, face shape, skin tone, distinctive features, and exact hairstyle, length and color.** The face remains clearly recognizable despite the expressive construction. Hair is especially sculptural, formed from bold ropes, sweeps and ridges of paint following the original hair's direction and volume. Use broken natural color, with violet, blue and green worked into shadows instead of grey or black.
Frame the sculptural bust closely from the upper chest to the top of the head. She faces us naturally with her head upright and both eyes clearly visible, her head occupying roughly 30% of the image height. The sculpture is the dominant subject; only enough of its base is visible to establish that it physically exists in the atelier. Excess paint running over the shoulders.
Place it in a romantic, generations-old artist's atelier: aged timber, worn plaster, antique easels, stacked canvases, portfolios, drawing tools and pinned studies. A huge ribbed iron-and-glass industrial skylight fills the studio with soft directional daylight, atmospheric dust and long shadows. Shallow depth of field.
No held objects, eyewear or watches. Worn necklaces, earrings and piercings are fine. Show hands or arms only when touching the body.`,
    avoid: `**Avoid:** flat paintings, canvas portraits, smooth or photorealistic skin, thin or blended paint, uniform brushwork, grey or black shadows. The subject must read unmistakably as a **solid sculptural object physically built from thick oil paint**.`,
  },
  // impressionist: replaced 2026-08-21. Rich's rewrite, shot and approved
  // before install - the render is in H:\minramas\public\previews\draft-shoot.
  //
  // WHERE THE LIKENESS CLAUSE SITS IS THE POINT. It is INSIDE the material
  // paragraph - "Preserve the subject's likeness, face shape, skin tone,
  // distinctive features, and exact hairstyle, length and color" - not
  // appended after the body.
  //
  // A whole afternoon of 21 August went on the opposite approach: a shared
  // identity block appended to twenty bodies. Four drafts of it, each
  // fixing one fault and causing another - a named beard became a full grey
  // beard, a named age aged him a decade, and by the fourth draft the block
  // was long enough that NB2 rendered a face and treated the material as
  // decoration. Plushy came back with no fabric at all.
  //
  // The drafts are inert files on H:. Nothing from them was installed.
  //
  // The lesson, and it is Rich's finding rather than a theory: likeness
  // language belongs among the material instructions as one of them, not
  // stacked behind them as a correction. A block that arrives last reads as
  // the brief, and the material becomes an afterthought.
  // impressionist: paint SCULPTURE — a bust built from impasto, standing in a studio.
  // Not a canvas. oil_impasto is the flat painting; these two must not converge.

  folded_book: {
    id:    'folded_book',
    body:  `Transform the entire figure — face included — into a fine-art sculpture assembled from folded and layered book pages, Every surface is paper: the face, hair, neck, shoulders, chest, garment, and arms are all built from curled paper ribbons, folded pages, and layered printed sheets. The paper layers across the face follow the person's real facial structure — overlapping pages shape the planes of the forehead, brow, nose, cheeks, and lips so the likeness stays clearly recognizable, while the surface reads unmistakably as layered paper rather than skin. Hair is formed from paper ribbons that follow the source subject's actual hairstyle exactly — same length, direction, volume, and character; the paper interprets the real hair and never invents wild curls, paper spirals, or fantasy hair shapes. Broad sweeping ribbons define the major forms; individual printed pages stay visible throughout. Elegant paper architecture. No letters legible, no plaque. Framed from mid-chest to the top of the head, both shoulders and upper arms fully rendered. The figure faces us naturally, head upright, with both eyes clearly visible. The subject's own garment carries through in the same material. Flattering soft key light, shadow separating jaw from neck. Clear the skin — blemishes, spots and blotchiness go. Keep permanent structure: lines, scars and the natural asymmetry of the face. Add nothing that is not in the source. Never reshape, enlarge eyes, correct asymmetry or de-age. Background: an old library reading room — shelves and low lamps, heavily out of focus. The sculpture rests on a wooden lectern, only a suggestion of it visible; the figure, not the room, dominates the photograph. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: `Avoid a photo-realistic or smooth lifelike face — the face is built from layered paper like the rest of the figure, not left as skin. Avoid carved relief, engraved surfaces, stacked page-edge carving, paper-cut or woodcut techniques, and topographic page slicing. Avoid chaotic paper strips that destroy the likeness, and avoid generic wild paper curls or spirals replacing the real hairstyle.`,
  },
  // folded_book: restored VERBATIM from the CENG batch files 08-02. Do not rewrite from plates.

  bronze: {
    id:    'bronze',
    body:  `make the subject into a realistic patinated bronze sculpture — classic warm bronze with deep verdigris settling into the recesses and bright polish on the raised features: brow, cheekbones, nose bridge and jaw. Face, hair and garment all rendered in the same patinated bronze, dignified and tasteful, never costume-like. Hard directional key light from the upper left with deep shadow across the right and strong falloff. Professional magazine-cover photography. No letters, no plaque. The entire sculpture is bronze — no other materials, no real skin, hair or nails. Framed from mid-chest to the top of the head, both shoulders and upper arms fully rendered. The figure faces us naturally, head upright, with both eyes clearly visible. The subject's own garment carries through in the same material. Flattering soft key light, shadow separating jaw from neck. Clear the skin — blemishes, spots and blotchiness go. Keep permanent structure: lines, scars and the natural asymmetry of the face. Add nothing that is not in the source. Never reshape, enlarge eyes, correct asymmetry or de-age. Background: a civic plaza at dusk, warm low light, heavily out of focus. The sculpture stands on a weathered granite pedestal. Only a suggestion of the pedestal is visible below; the sculpture, not the plaza, dominates the photograph. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.
The likeness is essential. Maintain micro facial gestures, imperfections, changes in symmetry. all the characteristics that make this person this person. The hair should be organically faithful in messy or organized condition.`,
    avoid: null,
  },
  // bronze: restored VERBATIM from the CENG batch files 08-02. Do not rewrite from plates.

  charcoal_chalk: {
    id:    'charcoal_chalk',
    body:  `Rebuild the subject as a **solid three-dimensional sculpture made entirely from compressed charcoal, broken charcoal sticks and white Conté chalk, not a drawing.** Face, hair, neck, garment and shoulders have real sculptural mass, formed from dense fractured charcoal with carved facets, broken edges, embedded sticks and visible tool marks. Raised Conté chalk creates dimensional white highlights across the dark charcoal.
**Preserve the subject's likeness, face shape, age, skin tone relationships, natural asymmetry, scars, and exact hairstyle, length and direction.** Keep the person clearly recognizable despite the fractured material. Hair becomes sweeping charcoal ribbons, splines and layered shards. Retain the original garment, reconstructed in the same charcoal material.
Frame mid-chest to top of head, face prominent, camera at eye level, eyes toward viewer, natural warm smile. Both shoulders fully rendered. Sculpture stands on a simple base, only a suggestion of it visible below the figure. Fine charcoal dust, chalk powder and a few fragments hang subtly in the air.
Set in a **beautiful old-world artist's atelier**, heavily blurred: aged timber, plaster walls, antique easels, stacked canvases, pinned charcoal studies and drawing tools beneath a huge ribbed iron-and-glass skylight. Soft directional daylight reveals charcoal texture, chalk buildup and airborne dust. Atmospheric, romantic, shallow depth of field.
Clear temporary blemishes and blotchiness, but **do not reshape, de-age, enlarge eyes, correct asymmetry or alter permanent facial structure.** No held objects, eyewear, watches, plaques or legible text. Worn jewellery is fine.`,
    avoid: `**Avoid:** 2D charcoal drawings, paper texture, blended shading, smooth surfaces, painted skin, or losing sculptural mass and likeness.`,
  },
  // charcoal_chalk: restored VERBATIM from the CENG batch files 08-02. Do not rewrite from plates.

  chocolate: {
    id:    'chocolate',
    body:  `convert the subject into a rich chocolate sculpture. smooth brown milk chocolate with highly detailed features. do not crop subject. head and shoulders should be visible. satin sheen on entire sculpture Framed from mid-chest to the top of the head, both shoulders and upper arms fully rendered. The subject faces us naturally, head upright, with both eyes clearly visible. The subject's own garment carries through in the same material. Flattering soft key light, shadow separating jaw from neck. Clear the skin - blemishes, spots and blotchiness go. Keep permanent structure: lines, scars and the natural asymmetry of the face. Add nothing that is not in the source. Never reshape, enlarge eyes, correct asymmetry or de-age. No held objects - no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.
make the subject out of multiple types of chocolate tones, dark, mocha, latte, milk. and seperate them by skin, hair, clothes.
background: a 1920's european chocolate shop. ornate and fancy. brass, glass and wood.
The likeness is essential. Maintain micro facial gestures, imperfections, changes in symmetry. all the characteristics that make this person this person. The hair should be organically faithful in messy or organized condition.`,
    avoid: null,
  },
  // chocolate: restored VERBATIM from the CENG batch files 08-02. Do not rewrite from plates.

  coral: {
    id:    'coral',
    body:  `Make the subject a bust built entirely from hard calcareous coral — rich colours and the whole surface a porous mesh of small cups. The coral is grown into THIS person's own structure. Likeness is essential: keep the shape and character of his face, his natural asymmetry, and the micro gestures of his expression. Do not add weight and do not age him. NO human hair.

Branching staghorn forms mass out where the hair should be, following his real hairline, hairstyle, length and direction — do not invent hair he does not have. Thin brain-coral ridges run across the shoulders. The face is the smoothest passage, worked in fine plating coral so the features stay clean while the porous texture still reads across it. Lips are coral. No skin, no real hair. Eyes are real, with a clear catchlight.

Frame from the stomach to the top of the head. He faces us naturally with both eyes clearly visible. The scene is undersea: streams of volumetric light falling from above, schools of fish swimming around the bust and one or two crossing in front of it, the water deepening into blue behind. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: null,
  },
  // coral: restored VERBATIM from the CENG batch files 08-02. Do not rewrite from plates.

  // driftwood_resin: RETIRED 2026-09-15 by Rich.

  fire_face: {
    id:    'fire_face',
    body:  `Sculpt the figure from living fire and ember — the body made of flame, glowing coals and rising sparks that coalesce into the shape of a person. Denser and brighter where the fire gathers into the head and shoulders, thinning into sparks and smoke at the edges. The face is clearly defined and unmistakably this person, formed from flame, never from skin. Frame her from the upper chest to the top of the head, facing us naturally with both eyes clearly visible, her head occupying roughly 30% of the image height. The subject's own garment carries through in the same material. Flattering soft key light, shadow separating jaw from neck. Clear the skin — blemishes, spots and blotchiness go. Keep permanent structure: lines, scars and the natural asymmetry of the face. Add nothing that is not in the source. Never reshape, enlarge eyes, correct asymmetry or de-age. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.
The likeness is essential. Maintain micro facial gestures, imperfections, changes in symmetry. all the characteristics that make this person this person. The hair should be organically faithful in messy or organized condition.`,
    avoid: null,
  },
  // fire_face: restored VERBATIM from the CENG batch files 08-02. Do not rewrite from plates.

  jade: {
    id:    'jade',
    body:  `make the subject into a realistic carved jade statue, dramatic lighting, sub-surface scattering, highly polished. professional grade photography for a magazine cover. No letters, no plaque. The background should be a japanese temple in a cherry blossom park at night (slightly blurred). The eyes are carved jade like the rest of the piece, holding the subject's own eye shape and gaze — never photoreal, amber, or glass eyes. Light transmits through the thinnest sections; the light originates outside the piece and the jade transmits it, never emits. Do not over illuminate facial features internally. Polished but not glassy — a soft waxy lustre. Framed from mid-chest to the top of the head, both shoulders and upper arms fully rendered. The subject faces us naturally, head upright, with both eyes clearly visible. The subject's own garment carries through in the same material. Flattering soft key light, shadow separating jaw from neck. Clear the skin — blemishes, spots and blotchiness go. Keep permanent structure: lines, scars and the natural asymmetry of the face. Add nothing that is not in the source. Never reshape, enlarge eyes, correct asymmetry or de-age. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.
The likeness is essential. Maintain micro facial gestures, imperfections, changes in symmetry. all the characteristics that make this person this person. The hair should be organically faithful in messy or organized condition.`,
    avoid: null,
  },
  // jade: restored VERBATIM from the CENG batch files 08-02. Do not rewrite from plates.

  lichen_granite: {
    id:    'lichen_granite',
    body:  `The subject is carved directly from a massive ancient granite monolith rising from the forest floor, preserving the subject's likeness while remaining unmistakably part of the original boulder. The stone surface is weathered by centuries of moss, colorful lichens, delicate ferns, creeping vines, and tiny woodland plants that naturally reclaim cracks and ledges, while the subject's existing hair becomes moss, roots, and woodland growth that preserve its original silhouette. Warm shafts of sunlight filter through towering trees, illuminating damp stone and drifting forest particles. Preserve existing clothing naturally carved into the stone, no human skin. Existing clothing remains, carved from the same weathered granite and integrated seamlessly into the monolith. Framed from mid-chest to the top of the head, both shoulders and upper arms fully rendered. Only the carved face and shoulders read close in this photograph; the rest of the monolith remains implied by the frame, not shown. The figure faces us naturally, head upright, with both eyes clearly visible. The subject's own garment carries through in the same material. Flattering soft key light, shadow separating jaw from neck. Clear the skin — blemishes, spots and blotchiness go. Keep permanent structure: lines, scars and the natural asymmetry of the face. Add nothing that is not in the source. Never reshape, enlarge eyes, correct asymmetry or de-age. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: null,
  },
  // lichen_granite: restored VERBATIM from the CENG batch files 08-02. Do not rewrite from plates.

  mercury: {
    id:    'mercury',
    body:  `Render the subject in liquid mercury caught in dynamic transformation — a mirror-perfect chrome figure in the act of dissolving and re-forming. the clothed figure is hyper-reflective polished liquid metal, but alive with motion: ribbons and sheets of mercury peel and fling outward, droplets break away and hang suspended in the air, and parts of the form stretch into liquid tendrils mid-splash, like the surface of mercury disturbed and frozen at its most dramatic instant. Strong directional gallery light rakes across the chrome so reflections and droplets blaze. Surreal, kinetic, and impossibly fluid — a body in liquid-metal flux, not a static statue. Frame her closely from the upper chest to the top of the head, facing us naturally with both eyes clearly visible and her head roughly 30% of the image height. Let the mercury ribbons, droplets and tendrils break outward around this close portrait rather than pulling the camera away to show the entire sculpture. A suggestion of the brushed-steel base may remain below. The subject's own garment carries through in the same material. Flattering soft key light, shadow separating jaw from neck. Never reshape, enlarge eyes, correct asymmetry or de-age. Background: a dark room scattered with coloured lights, heavily out of focus. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: `Avoid a still, solid, symmetric chrome figure — the drama is in the motion, the breaking droplets, and the peeling ribbons of metal. Avoid reflections so chaotic the face is lost; the likeness reads clearly in the mirrored surface. Avoid any non-silver color. Avoid photorealistic skin on the face; it is liquid chrome like the rest.`,
  },
  // mercury: restored VERBATIM from the CENG batch files 08-02. Do not rewrite from plates.

  neon: {
    id:    'neon',
    body:  `highly detailed neon tube sculpture. fully 3d in all three directions. implied volume. use negative space. use monochromate blues with variations on value. mounted in a small shops storefront window at night, rain on the glass, the shop dark behind. wires and electrical lines visible. at least 150 tubes Frame her from the upper chest to the top of the head, facing us naturally with both eyes clearly visible. Her head occupies roughly 30% of the image height. The subject's own garment carries through in the same material. Keep permanent structure: lines, scars and the natural asymmetry of the face. Add nothing that is not in the source. Never reshape, enlarge eyes, correct asymmetry or de-age. No held objects - no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.
new york style diner interior behind the glass.
The likeness is essential. Maintain micro facial gestures, imperfections, changes in symmetry. all the characteristics that make this person this person. The hair should be organically faithful in messy or organized condition.`,
    avoid: null,
  },
  // neon: restored VERBATIM from the CENG batch files 08-02. Do not rewrite from plates.

  petal_sculpture: {
    id:    'petal_sculpture',
    body:  `The subject is sculpted entirely from thousands of densely layered flower petals, creating a seamless floral sculpture with no visible skin. The likeness emerges through flowing planes of overlapping petals rather than individual flowers, while only occasional blossoms appear to reveal the material. Rich gradients of crimson, scarlet, coral, tangerine, peach, magenta, fuchsia, violet, lavender, and deep burgundy flow naturally across the sculpture like a living oil painting. Hair transforms into sweeping masses of layered petals that preserve the original hairstyle, blending seamlessly into the figure. Dramatic spring sunlight with warm rim light. Avoid bouquets, floral crowns, flower garlands, makeup effects, visible skin, individual flowers covering the face, decorative arrangements, or flowers attached to a person. The petals themselves are the sculptural material. Blurred green foliage behind, warm sunlight from the left. Frame her closely from the upper chest to the top of the head, facing us naturally with both eyes clearly visible. Her head occupies roughly 30% of the image height. A hint of the dark wood plinth may remain below the portrait, but she fills the image. The subject's own garment carries through in the same material. Flattering soft key light, shadow separating jaw from neck. Clear the skin — blemishes, spots and blotchiness go. Keep permanent structure: lines, scars and the natural asymmetry of the face. Add nothing that is not in the source. Never reshape, enlarge eyes, correct asymmetry or de-age. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: null,
  },
  // petal_sculpture: restored VERBATIM from the CENG batch files 08-02. Do not rewrite from plates.

  plushy: {
    id:    'plushy',
    body:  `Transform the entire subject into an adorable, soft, slightly overstuffed handmade plush toy, preserving strong facial likeness while gently idealizing the subject's attractiveness and warmth. Give the face a sweet, lovable expression, softly flattering proportions and a subtle friendly smile without becoming cartoonish. Very soft fabric, visible hand stitching, gently uneven seams and cuddly compression. Clothing carries through entirely in soft knitted and stuffed materials.
Capture the micro gestures in the face, any turned up eyebrows, subtle smirks, dimples. bring out the subjects character.
Double check hair color and maintain. do not prematurely gray or embellish. 
make eye color standout in doll. dont change face shape, accentuate it for the doll.
Make her the unmistakable center of the portrait, facing us naturally with her head upright and both eyes clearly visible. Frame her closely from the upper chest to the top of the head, with her head occupying roughly 30% of the image height. Place only one or two smaller companion plushies beside her, close enough to create the feeling of plush friends without competing with her or making her small in the scene.

Keep the setting cozy and simple, with warm bedside light, soft creamy bedding and generous soft fill. Lovable, cuddly and deeply comforting, like a treasured handmade plush with one or two favorite companions.
No letters or held objects.`,
    avoid: null,
  },
  // plushy: restored VERBATIM from the CENG batch files 08-02. Do not rewrite from plates.

  polished_gold: {
    id:    'polished_gold',
    body:  `Transform the entire figure into a contemporary polished gold sculpture — mirror-bright warm yellow gold with a high specular finish, the surface smooth and flowing with no visible tool marks. hair is poured liguid gold that matches the subjects with deep carved separations catching bright highlights. No human skin anywhere — the face is polished gold like the rest. Framed from mid-chest to the top of the head, both shoulders and upper arms fully rendered. The figure faces us naturally, head upright, with both eyes clearly visible. The subject's own garment carries through in the same material.  Flattering soft key light, shadow separating jaw from neck. the background is an expensively appointed conservatory with many windows with warm lighting streaming through inside potted trees and plants. Make the creation match age.
Mainting subjects hair style, hairline, face shape. micro gestures.
No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.
The likeness is essential. Maintain micro facial gestures, imperfections, changes in symmetry. all the characteristics that make this person this person. The hair should be organically faithful in messy or organized condition.`,
    avoid: null,
  },
  // polished_gold: restored VERBATIM from the CENG batch files 08-02. Do not rewrite from plates.

  reclaimed_bronze: {
    id:    'reclaimed_bronze',
    body:  `Transform the figure into a weathered bronze statue long reclaimed by nature. The metal is deep verdigris — green-blue patina over warm bronze — and across it grows a living layer of soft moss, pale lichen, and a few small ferns sprouting from crevices at the shoulders and base. Some bronze still gleams where rain has worn it smooth; elsewhere nature has taken hold. A romantic image of time passing and beauty in gentle decay. Do not remove clothes or adjust gender. Background: an overgrown formal garden — a hedge gone wild, a stone balustrade, ivy across old brick. green filtered daylight, deep shade, heavily out of focus. Frame her from the upper chest to the top of the head, facing us naturally with her head upright and both eyes clearly visible. Her head occupies roughly 30% of the image height, with her eyes around the upper third of the image. The subject's own garment carries through in the same material. Flattering soft key light, shadow separating jaw from neck. Clear the skin — blemishes, spots and blotchiness go. Keep permanent structure: lines, scars and the natural asymmetry of the face. Add nothing that is not in the source. Never reshape, enlarge eyes, correct asymmetry or de-age. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.
The likeness is essential. Maintain micro facial gestures, imperfections, changes in symmetry. all the characteristics that make this person this person. The hair should be organically faithful in messy or organized condition.`,
    avoid: null,
  },
  // reclaimed_bronze: restored VERBATIM from the CENG batch files 08-02. Do not rewrite from plates.

  renaissance: {
    id:    'renaissance',
    body:  `make the subject a realistic photo of a Renaissance nobleman. warm earth palette of umber, ochre, deep red and black. slashed velvet doublet with full soft sleeves, a fine linen shirt at the collar, a single gold chain. no ruff. man facing front, both eyes clearly visible, three-quarter turn of the shoulders. zoom in for torso and headshot. face should be 20% of image. calm, settled expression. do not modify ethnicity. Background: a painter's loggia — stone arches opening onto a Tuscan hillside, cypresses, warm late afternoon light, slightly out of focus. Framed from mid-chest to the top of the head, both shoulders and upper arms fully rendered. The subject's own garment carries through in the same material. Flattering soft key light, shadow separating jaw from neck. Clear the skin — blemishes, spots and blotchiness go. Keep permanent structure: lines, scars and the natural asymmetry of the face. Add nothing that is not in the source. Never reshape, enlarge eyes, correct asymmetry or de-age. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.
desaturate skin colors 15% and add a filter to age the image slightly
The likeness is essential. Maintain micro facial gestures, imperfections, changes in symmetry. all the characteristics that make this person this person. The hair should be organically faithful in messy or organized condition.`,
    avoid: null,
  },
  // renaissance: restored VERBATIM from the CENG batch files 08-02. Do not rewrite from plates.

  sandstone: {
    id:    'sandstone',
    body:  `The subject is sculpted from ancient wind-carved sandstone — flowing strata, natural erosion, weathered edges, and mineral banding that define the face and body while preserving the likeness. The subject's own clothing carries through, carved from the same banded stone. Fine desert sand drifts from the form as low evening light grazes the surface. The original hairstyle becomes weathered sandstone layers. No human skin, eyes, or hair. Framed from mid-chest to the top of the head, both shoulders and upper arms fully rendered. The subject faces us naturally, head upright, with both eyes clearly visible. The subject's own garment carries through in the same material. Flattering soft key light, shadow separating jaw from neck. Clear the skin — blemishes, spots and blotchiness go. Keep permanent structure: lines, scars and the natural asymmetry of the face. Add nothing that is not in the source. Never reshape, enlarge eyes, correct asymmetry or de-age. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: null,
  },
  // sandstone: restored VERBATIM from the CENG batch files 08-02. Do not rewrite from plates.

  sea_glass: {
    id:    'sea_glass',
    body:  `The subject is sculpted from a single continuous form of weathered translucent beach glass, with flowing strands of individually worn sea glass preserving the original hairstyle. Frosted seafoam, aqua, emerald, turquoise and cobalt glass glow with brilliant internal caustics and refracted sunlight, while tiny amber fragments appear only as subtle accents. Ocean foam, spray and flowing water wrap naturally around the sculpture as it emerges from the surf. Dramatic backlighting through sea spray. Turn clothing into sea glass and very translucent. Framed from mid-chest to the top of the head, both shoulders and upper arms fully rendered. The subject faces us naturally, head upright, with both eyes clearly visible. The subject's own garment carries through in the same material. Flattering soft key light, shadow separating jaw from neck. Clear the skin — blemishes, spots and blotchiness go. Keep permanent structure: lines, scars and the natural asymmetry of the face. Add nothing that is not in the source. Bright catchlight in both eyes. Never reshape, enlarge eyes, correct asymmetry or de-age. Background: a rocky shoreline in low sun, surf breaking behind, heavily out of focus. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.
Maintain: hair length, style and hairline. Do not invent hair
The likeness is essential. Maintain micro facial gestures, imperfections, changes in symmetry. all the characteristics that make this person this person. The hair should be organically faithful in messy or organized condition.`,
    avoid: `No skin, ceramic, mosaic or tiled appearance.`,
  },
  // sea_glass: restored VERBATIM from the CENG batch files 08-02. Do not rewrite from plates.

  sheet_music: {
    id:    'sheet_music',
    body:  `Transform the entire figure into a museum-quality sculpture constructed from sheet music, musical notation, manuscript pages, and flowing musical scores. The complete sculpture—including head, hair, shoulders, chest, garment fabric, and arms—emerges from thousands of folded, curled, layered, and suspended pages. No conventional human surfaces remain anywhere on the form. Musical staffs sweep across the face, neck, shoulders, chest, garment, and arms like topographic contours. Notes, rests, clefs, and dynamic markings become structural elements that define the nose, lips, cheeks, hair, collar, shoulder line, and arm contours. Hair is formed from cascading ribbons of sheet music twisting through space like melodies frozen in motion. Portions of the sculpture appear to unravel into floating pages and drifting notes, creating a sense of music escaping the form. No human skin anywhere — the face, neck, forehead and ears are all built from layered notation pages, not skin. The staffs and notation continue across the entire face. Avoid flat printed surfaces, 2D sheet music collage, or pages without dimensional architecture. Avoid losing the likeness — the notation follows the person's true facial structure so they remain clearly recognizable. Sculpture on a base on the stage of an empty symphony hall — music stands and chairs in rows behind, a cello and timpani left where the players finished, tiered seating receding into the dark, one warm working light overhead. Keep her large and dominant in the image, facing us naturally with both eyes clearly visible. Frame from the upper chest to the top of the head, with her head roughly 30% of the image height. The symphony hall remains atmospheric and heavily out of focus behind her.  No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: null,
  },
  // sheet_music: restored VERBATIM from the CENG batch files 08-02. Do not rewrite from plates.

  stained_glass: {
    id:    'stained_glass',
    body:  `Transform the subject into a fully three-dimensional stained-glass portrait sculpture, combining intricate Tiffany art glass with the physical anatomy and volume of a sculpted bust.

Construct the entire subject from a very large number of individually fitted pieces of real art glass: many small irregular shards, chips, slivers and fractured polygons with organic variation in shape and scale. The fragmentation is especially fine across the face, with numerous pieces describing the forehead, eyes, nose, cheeks, lips, chin and jaw. The pieces physically wrap around the curved anatomy, preserving projecting nose, recessed eyes, cheekbones, jaw, neck and shoulders. It must read as a solid 3D sculpture, never a flat mosaic.

Join the glass with exceptionally fine metallic GOLD wire, approximately the visual thickness of delicate jewelry wire. The gold lines are crisp, hairline-thin and subordinate to the glass, even where many fragments meet.

Use richly varied translucent cathedral, opalescent and jewel-toned art glass: ivory, pearl, amber, burgundy, wine, smoky blue, violet, rose and touches of gold. Neighboring fragments vary in translucency, marbling, texture, density and color, creating a rich handcrafted surface.

Preserve a strong recognizable likeness. Turn the head only 5–10 degrees from straight-on, upright, with both eyes clearly visible.

Use a medium upper-chest portrait showing the complete head, neck, shoulders and substantial upper chest with comfortable space around the subject.

Use TWO distinct light sources. First, warm INTERNAL illumination glows outward through the sculpture, making individual fragments luminous at different intensities according to their color, thickness and opacity. Second, soft directional EXTERNAL light falls across the sculpture, creating reflections, highlights and sculptural shadows across the forehead, eye sockets, nose, cheeks, lips, jaw and neck. Balance both sources: internal light makes the glass glow; external light reveals its physical form. Keep beautiful falloff, darker jewel tones and recessed shadows so the face remains strongly dimensional rather than uniformly bright.

Every visible part of the subject is glass and fine gold wire. Background: an atmospheric Tiffany lamp shop with softly glowing stained-glass lamps, shallow depth of field.`,
    avoid: `Avoid thick lead, black outlines, heavy solder, raised ribs or broad seams; joints must be hairline-thin metallic gold wire. Avoid large simple facial panels, regular tiles, repetitive grids or symmetrical segmentation. Do not reduce the many-piece fractured construction. Avoid flat stained glass, mosaic-window appearance, human skin or painted surfaces. Avoid losing facial anatomy beneath the fragmentation. Avoid dim glass, flat lighting, uniform internal glow, blown highlights or washed-out colors. Both internal transmitted glow and external directional lighting must be visible. Avoid close-up framing, oversized heads, cropped hair or cropped shoulders.`,
  },
  // stained_glass: restored VERBATIM from the CENG batch files 08-02. Do not rewrite from plates.

  tidewood: {
    id:    'tidewood',
    body:  `The subject is sculpted from weathered driftwood shaped by decades of wind, waves, and saltwater, with deeply textured grain flowing naturally through the face and body while preserving the subject's likeness. Brilliant translucent blue-green resin fills natural cracks and knots, glowing from within with ocean caustics, tiny trapped bubbles, and refracted light. preserve the original hairstyle as flowing driftwood and resin, no human skin. Framed from mid-chest to the top of the head, both shoulders and upper arms fully rendered. The figure faces us naturally, head upright, with both eyes clearly visible. The subject's own garment carries through in the same material. Flattering soft key light, shadow separating jaw from neck. Clear the skin — blemishes, spots and blotchiness go. Keep permanent structure: lines, scars and the natural asymmetry of the face. Add nothing that is not in the source. Never reshape, enlarge eyes, correct asymmetry or de-age. Background: a timber boathouse deck, grey sea light, heavily out of focus. The sculpture rests on a raw driftwood block, only a suggestion of it visible below the figure. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: null,
  },
  // tidewood: restored VERBATIM from the CENG batch files 08-02. Do not rewrite from plates.

  watercolour: {
    id:    'watercolour',
    body:  `Rebuild the subject as a three-dimensional bust painted in watercolour — a solid object with real volume, not a picture on paper. The subject faces us naturally, head upright, with both eyes clearly visible. The whole form is soft transparent washes: the face, hair, shoulders and garment modelled in light and shade, with hard edges where a wash dried against itself and the white of the surface left bare at the brightest points. The paint is still wet. Colour runs down the shoulders and the front of the garment in fine coloured rivulets and drips, gathering in bright pools of red, ochre and violet on the round white board the bust stands on. Colours natural to this person's complexion and clothing, transparent and luminous, granulating in the low spots. Likeness is critical. Framed from mid-chest to the top of the head, both shoulders and upper arms fully rendered. Keep permanent structure: lines, scars and the natural asymmetry of the face. Never reshape, enlarge eyes, correct asymmetry or de-age. Set in a beautiful old-world artist's atelier, cluttered and eclectic, with dark aged timber, plaster walls, antique easels, stacked canvases, portfolios, drawing tools and old studies casually pinned around the room. Above is a huge ribbed industrial skylight of aged iron and glass, flooding the studio with dramatic soft daylight and long directional shadows. Atmospheric, romantic, slightly dusty, collected over generations rather than designed. Shallow depth of field. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: `Avoid a flat painting or anything on paper — this is a solid object standing on a board. Avoid opaque or body colour. Avoid a photographic face. Avoid a bright white modern gallery; the room is an old cluttered atelier.`,
  },
  // watercolour: a SCULPTURE with wet washes running off it onto a board. NOT a flat
  // painting on paper — that was the failure case. Atelier, not a white studio.

  wild_west: {
    id:    'wild_west',
    body:  `make the subject a realistic photo of a frontier man of the American West, 1880s. muted palette of dust, tobacco brown, faded indigo and oxblood — low in contrast, no clean whites, everything worn and sun-faded. a wool waistcoat over a collarless shirt, a knotted neckerchief, a broad felt hat creased and stained with wear. man facing front, both eyes clearly visible, three-quarter turn of the shoulders. framed from mid-chest to the top of the hat. face should be 20% of image. do not crop the hat. calm, settled expression, weathered skin. do not modify ethnicity. likeness is important. Background: a saloon back room — plank walls, a stove, bottles on a shelf, one dirty window off to the left. deep shadow, warm dim light falling off fast. heavily out of focus, only shapes and glow readable. The subject's own garment carries through in the same material. Flattering soft key light, shadow separating jaw from neck. Clear the skin — blemishes, spots and blotchiness go. Keep permanent structure: lines, scars and the natural asymmetry of the face. Add nothing that is not in the source. Never reshape, enlarge eyes, correct asymmetry or de-age. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: null,
  },
  // wild_west: restored VERBATIM from the CENG batch files 08-02. Do not rewrite from plates.

  linocut: {
    id:    'linocut',
    body:  `Redraw the subject as a hand-cut linocut print — bold black ink on cream paper, the image built entirely from carved marks. Broad cleared areas of pure white, dense black masses, and the form described by parallel gouge strokes that swell and taper. Visible slips of the blade and small imperfect edges where the lino chipped. The hair is a solid black shape cut with a few sweeping white gouges. One second colour, a flat overprinted ochre or red, slightly out of register. Likeness is critical. No lettering. The finished linocut print fills almost the entire image and is viewed nearly straight-on, with only a narrow irregular paper edge visible. Within the print, she faces us directly with both eyes clearly visible, framed from upper chest to top of head, her head roughly 30% of the print height. Allow only a soft suggestion of the atelier beyond the paper. Set in a beautiful old-world artist's atelier, cluttered and eclectic, with dark aged timber, plaster walls, antique easels, stacked canvases, portfolios, drawing tools and old studies casually pinned around the room. Above is a huge ribbed industrial skylight of aged iron and glass, flooding the studio with dramatic soft daylight and long directional shadows. Atmospheric, romantic, slightly dusty, collected over generations rather than designed. Shallow depth of field. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: `Avoid grey tones or shading — the image is black, white and one flat colour. Avoid photographic rendering. Avoid a sculpture.`,
  },
  // linocut: NEW.

  oil_impasto: {
    id:    'oil_impasto',
    body:  `Repaint the subject in thick oil applied entirely with a palette knife on canvas — broad flat slabs of colour laid edge to edge, each stroke a single confident pass with a hard ridge where the knife lifted. No blending anywhere, no brushwork. The face is built from maybe forty knife strokes, the planes reading through colour temperature rather than line, and the likeness carried by where the warm and cool slabs meet. A rich restrained palette — the subject's own colours pushed, umber and ochre against slate and near-black. The garment in wider, looser slabs, and the background in the broadest of all, blocked in around the head. Likeness is critical; the person reads clearly at a distance. The painting itself fills almost the entire image, seen nearly straight-on. Within the painting, she faces us with her head upright and both eyes clearly visible, framed from upper chest to top of head, her head roughly 30% of the painting height. Only a narrow suggestion of the canvas edge and easel remains visible. Raking light across the surface so the paint's thickness casts its own small shadows. Set in a beautiful old-world artist's atelier, cluttered and eclectic, with dark aged timber, plaster walls, antique easels, stacked canvases, portfolios, drawing tools and old studies casually pinned around the room. Above is a huge ribbed industrial skylight of aged iron and glass, flooding the studio with dramatic soft daylight and long directional shadows. Atmospheric, romantic, slightly dusty, collected over generations rather than designed. Shallow depth of field. Preserve natural facial character, asymmetry and expression. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: `Avoid a three-dimensional sculpture or a bust — this is flat paint on a canvas. Avoid brushwork or blended gradients. Avoid a smooth photographic face. Avoid broken dabs and short strokes; every mark is a wide knife slab.`,
  },
  // oil_impasto: FLAT canvas on an easel in the house atelier. Knife slabs only —
  // kept deliberately distinct from impressionist, which is the paint sculpture.


  // ── MADE BY HAND ────────────────────────────────────────────────

  balloon_face: {
    id:    'balloon_face',
    body:  `Rebuild the subject as a **3D sculpture made entirely from inflated latex. Likeness is critical.** Preserve exact head shape, facial proportions, brow, eye spacing, nose, cheekbones, mouth, jaw, chin, natural asymmetry and subtle expression.
Form the face from **only three broad, partially inflated pieces of thin translucent balloon latex**, stretched and tensioned over the facial structure. The latex closely follows the underlying facial planes rather than becoming round or puffy. Preserve fine contours around the eyes, nose, mouth and cheeks through tension in the thin rubber, **not additional balloons**.
Recreate the exact hairline, hairstyle, length, color, direction and natural irregularity with layered balloon forms. Facial-hair density stays exact: **stubble remains stubble; never invent a beard or moustache.**
Colors follow the subject. Face latex derives from the real complexion; hair matches the actual hair color; garment retains its original colors. Keep the material unmistakably balloon latex: thin, slightly translucent, taut and glossy, with subtle stretching, seams and occasional pinches.
Frame her from the upper chest to the top of the head, facing us naturally, with her head roughly 30% of the image height and both eyes clearly visible. Real physical sculpture photographed in real light, with a heavily blurred upscale adult club party behind.`,
    avoid: `**Avoid:** segmented or patchwork faces, puffy cheeks, rounded generic features, altered facial structure, real skin or hair, painted-on features, children's colors, or sacrificing likeness for balloon-animal construction.`,
  },
  // balloon_face: First captured body. Refs existed, prompt never did.

  // beaded: CUT 2026-08-21 by Rich. The body is not lost - it is in the
  // archived copy at H:\minramas\lib\v1\portraits\portraits-bodies_NNN.ts.
  //
  // Removing it from here is only half. effect-registry.ts and the emitted
  // public/effect-registry.js still list it, and a tile with no body behind
  // it throws from getBody(). CUI owns that half.
  //
  // The style-ref folder lib/v1/portraits/style-refs/beaded/ is left alone -
  // MAX_STYLE_REFS is 0 so nothing reads it, and deleting files is against
  // the standing rule.

  origami: {
    id:    'origami',
    body:  `The subject is folded from paper — a single continuous sheet worked into the whole figure, every plane a crisp fold with a visible crease line, the paper's own grain and slight thickness reading at each edge. The face is built from a few confident planes: the brow, the bridge of the nose, the cheeks, the jaw, each a flat facet meeting at a sharp crease. Warm cream and soft indigo paper. Hair keeps its real shape and volume, folded in tighter pleats. The garment folds through in the same paper. Likeness is critical — the person reads clearly through the faceting. Frame from mid-chest to the top of the head. Face should occupy 30% of the image. She faces us naturally with her head upright and both eyes clearly visible. Photographic and highly idealized — a real folded object in real light. Background: a bare table under one soft lamp, deep shadow, heavily out of focus. Preserve natural facial character and asymmetry. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: `Avoid curved or moulded surfaces — every form is a flat fold. Avoid a paper crane or novelty shape. Avoid torn or crumpled paper. Avoid real skin or hair.`,
  },
  // origami: NEW.

  porcelain: {
    id:    'porcelain',
    body:  `The subject is modelled in glazed porcelain — fine white clay, hand-thrown and kiln-fired, with a soft glassy glaze pooling in the hollows and thinning to near-white on the raised planes. Hand-painted cobalt blue decoration runs across the garment and shoulders in small repeating floral motifs, the brushwork slightly uneven as a real hand leaves it. Fine crazing across the glaze, a chip at one edge, the unglazed foot showing raw biscuit. The face is porcelain throughout, glaze catching a single soft highlight on the cheek and brow. Hair keeps its real texture, length and shape, modelled in the same clay. Likeness is critical and comes before the material. Frame from mid-chest to the top of the head. Face should occupy 30% of the image. She faces us naturally, head upright, with both eyes clearly visible. Photographic and highly idealized — a real fired object in real light, beautifully made. Background: a potter's shelf, other pieces out of focus behind, north light. Preserve natural facial character, asymmetry, lines and scars. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: `Avoid changing the hair. Avoid a plastic or resin look — this is fired clay under glaze. Avoid decoration crossing the face. Avoid real skin or hair.`,
  },
  // porcelain: NEW. Named imperfections (chip, crazing, uneven brushwork) are what sell it as fired rather than rendered.

  quilted: {
    id:    'quilted',
    body:  `The subject is sewn from quilted fabric — panels of patterned cotton pieced together and stitched, with visible seams, running stitch lines and the soft puff of batting between the layers. The face is quilted cloth throughout: pieced panels shaped to the brow, cheeks and jaw, the stitching following the planes rather than the features. Eyes and mouth are embroidered in thread. Hair is cut and layered fabric in the real style and length. A folk palette of faded indigo, madder red, ochre and cream, prints small and repeating, the cloth softly worn. The garment carries through in pieced quilt. Likeness is critical. Frame from mid-chest to the top of the head. Face should occupy 30% of the image. She faces us naturally, head upright, with both eyes clearly visible. Idealized and beautiful. Photographic — a real object photographed in real light, not an illustration. Background: a quilter's room — a frame, folded bolts, a window with soft daylight, heavily out of focus. Keep permanent structure: lines, scars and the natural asymmetry of the face. Add nothing that is not in the source. Never reshape, enlarge eyes, correct asymmetry or de-age. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: `Avoid real skin or hair. Avoid a flat printed quilt or wall hanging — this is dimensional and sewn. Avoid a rag doll or novelty toy. Avoid stitching that traces the wrinkles of the face.`,
  },
  // quilted: Closes §9 item 8 (quilted IN). A later variant with thread hair + button eyes shot well and is worth exploring, not locked.


  // ── FANTASY & FUTURE ────────────────────────────────────────────

  clockwork: {
    id:    'clockwork',
    body:  `Rebuild the subject as a **clockwork automaton of shaped brass and steel, precisely fitted to THIS person's face.
The face is thin shaped brass plate following the subject's real facial planes, with hairline-fine panel joints. Human-sized eyes. Tiny gears, jewelled bearings and springs visible only through select openings at the temple, throat and shoulders.
NO real hair, skin, lips. Hair should always be  thick wires flowing in exactly the same organic pattern of the subects hair. no stubble.
Garment becomes engraved plate. Warm brass, blued steel and restrained verdigris. Frame stomach to top of head, facing us directly with both eyes clearly visible. Photographic, a real handcrafted object in real light.
Maintain likeness as much as possible. keep micro facial gestures and represent imperfections and imbalances in symmetry
likeness is essential. use real irises but metal whites of eyes. Do not accentuate eyes with diffrerent metals.
Set in a warm, cluttered old Swiss watchmaker's workshop overlooking a narrow cobbled European street. Antique tools, tiny drawers, clocks and brass instruments heavily blurred behind. Warm workshop light mixed with cool window daylight.
No held objects, eyewear or watches. Worn jewellery is fine.`,
    avoid: null,
  },
  // clockwork: NEW.

  dragon_skin: {
    id:    'dragon_skin',
    body:  `Frame from the stomach to the top of the head. Transform the subject into a dragon-human hybrid - the entire head and figure surfaced in fine iridescent dragon scale, deep emerald and oil-slick violet shifting through bronze and gold. The scale is laid over THIS person's own structure. Likeness is essential: keep the shape and character of his face, his natural asymmetry, and the micro gestures of his expression - the face is turned to the camera and lit, clearly this person. Do not add weight and do not age him.
The face is flatter lighter scales all the way through, including the mouth - scaled lips, no human teeth or gums. Larger armoured scale across the shoulders and chest, finer across the face. Keep the hairline, hairstyle, length and direction, rendered as scaled tendrils, and do not prematurely grey them.
Keep the eyes human skin blended from the scales, as if the humanity is still mournfully present.
A full dragon's body grows from the back - spined neck, ridged spine, a serpentine body curving down and away. Horns rise from the crown. Rebuild the garment in overlapping scale plate. Remove glasses and worn accessories. Powerful, mythic, jewel-like. Photographic.
Keep permanent structure: lines, scars and the natural asymmetry of the face. Add nothing that is not in the source. Never reshape, enlarge eyes, correct asymmetry or de-age. Background: a rock ledge at dusk, a cliff falling into haze behind, cold light from the left and warm firelight from the right, heavily out of focus. No held objects - no cups, glasses, phones, books, tools, watches or eyewear.`,
    avoid: `AVOID: Avoid human lips or teeth. Avoid glasses and worn accessories. Avoid the source fabric showing through the scale. Avoid an illustrated look.`,
  },
  // dragon_skin: supersedes 07-30 version
  // dragon_skin: §1.3 garment tail line deliberately REMOVED — it was preserving the source shirt.

  forest_guardian: {
    id:    'forest_guardian',
    body:  `The subject has become an ancient forest guardian, the entire head and figure carved from a single piece of deeply weathered oak heartwood — bark and grain are the substance, not a surface laid over skin. The whole face is wood: brow, cheeks, nose, lips and eyelids all carved, with no patch, seam or window of real skin anywhere. The hair becomes living roots, vines, moss and trailing ivy, keeping its original length, silhouette and movement. Tiny mushrooms, lichen and fresh growth emerge from the wood. The grain and fissures run in their own natural pattern across broad smooth planes — they do not follow or deepen the face's own lines and folds. Keep the grain coarser on hair, garment and edges; the central face stays finer. Frame from mid-chest to the top of the head. Face should occupy 30% of the image. The subject faces us naturally, head upright, with both eyes clearly visible. Warm shafts of sunlight through the forest canopy. Flattering soft key light, shadow separating jaw from neck. Keep permanent structure: lines, scars and the natural asymmetry of the face. Add nothing that is not in the source. Never reshape, enlarge eyes, correct asymmetry or de-age. Background: deep forest, warm shafts of light through the canopy, heavily out of focus. The form rises from a mossy fallen trunk. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.
The likeness is essential. Maintain micro facial gestures, imperfections, changes in symmetry. all the characteristics that make this person this person. The hair should be organically faithful in messy or organized condition.`,
    avoid: null,
  },
  // forest_guardian: supersedes 07-30 cut version
  // forest_guardian: id still unresolved — took moss_stone's slot. OPEN.

  magic_energy: {
    id:    'magic_energy',
    body:  `Sculpt the figure from pure glowing magical energy — swirling luminous energy, flowing ribbons of light, drifting embers, and crackling arcs of colour — violet, gold, cyan, and rose — that coalesce into the shape of a person. Denser and brighter where the energy gathers into the head, shoulders, and chest; thinning into wisps, sparks, and floating motes at the edges. The face is clearly defined and unmistakably this person, formed from light and energy, never from skin. Framed from mid-chest to the top of the head, both shoulders and upper arms fully rendered. The subject faces us naturally, head upright, with both eyes clearly visible. The subject's own garment carries through in the same material. Flattering soft key light, shadow separating jaw from neck. Clear the skin — blemishes, spots and blotchiness go. Keep permanent structure: lines, scars and the natural asymmetry of the face. Add nothing that is not in the source. Never reshape, enlarge eyes, correct asymmetry or de-age. fully 2d idealized illustration.
deep purple gradient background with wam light falling off to dark. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.
The likeness is essential. Maintain micro facial gestures, imperfections, changes in symmetry. all the characteristics that make this person this person. The hair should be organically faithful in messy or organized condition.`,
    avoid: null,
  },
  // magic_energy: supersedes pre-07-03 engine text
  // magic_energy: Family moved particulate -> flat_2d illustration. Typo 'wam' left as locked.

  retro_robot: {
    id:    'retro_robot',
    body:  `Transform the subject into a charming atomic-age tin robot, unmistakably the same person. Preserve the exact silhouette, shape and proportions of the subject's face, and preserve the natural size, spacing and placement of their features. Construct that familiar face from a few simple, smoothly pressed pieces of enamelled sheet metal, rather than reproducing human skin or substituting mechanical facial features.
Eyes remain the subject's normal size and shape, set naturally into the metal face. The mouth is a simple articulated metal mouth that preserves the subject's expression. No camera lenses, mechanical teeth, grille nose or exaggerated robot features. 
Capture micro gestures in the face. Double check hair color and maintain. do not prematurely gray or embellish. 
Frame her as a close upper-body portrait, facing us naturally with both eyes clearly visible. Her head occupies roughly 30% of the image height, with enough shoulders and upper body visible to show the construction of the robot.
Hair is overlapping pressed-metal strips about the width and thickness of gum wrappers, following the subject's real hairstyle, length and volume. Cream, red and chrome sheet metal, rivets, seams, gauges and antenna complete the robot.
The feeling is charming vintage tin toy brought to life, not cyborg, android or humanoid machinery. Retro-futurist 1950s city softly out of focus. No text or signage. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.
The likeness is essential. Maintain micro facial gestures, imperfections, changes in symmetry. all the characteristics that make this person this person. The hair should be organically faithful in messy or organized condition.`,
    avoid: null,
  },
  // retro_robot: supersedes 07-29 authored version
  // retro_robot: The gum-wrapper hair spec is the key finding of the session — a named craft object beats any describing clause.

  starfield: {
    id:    'starfield',
    body:  `The subject is formed from deep space — the body a volume of dark nebula gas, dust lanes and scattered stars that coalesce into the shape of a person. Denser and brighter through the head and shoulders, thinning to loose star fields at the edges. Cool indigo, teal and violet with a few warm gold stars threaded through. The face is clearly defined and unmistakably this person, formed from cloud and light, never from skin. Fully 2d idealized illustration. Frame from mid-chest to the top of the head. The subject faces us naturally, head upright, with both eyes clearly visible. Deep black background falling off from the figure's own glow. Keep permanent structure: lines, scars and the natural asymmetry of the face. Never reshape, enlarge eyes, correct asymmetry or de-age. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.
The likeness is essential. Maintain micro facial gestures, imperfections, changes in symmetry. all the characteristics that make this person this person. The hair should be organically faithful in messy or organized condition.`,
    avoid: `Avoid a solid body with stars painted on top. Avoid photographic rendering. Avoid real skin.`,
  },
  // starfield: NEW. Replaces the failed `cosmic`.


  // ── THE LIVING WORLD ────────────────────────────────────────────

  crystallized: {
    id:    'crystallized',
    body:  `The subject has crystallized out of solution - the whole figure grown as a single mineral formation, blue-green copper sulfate and alum crystals packed dense and interlocking, the entire mass crystal all the way through with no skin beneath. Sharp faceted blocks build the broad planes of the brow, cheek and jaw; finer needle growth crowds the hollows and the edges. The eyes are smooth polished crystal - clean rounded facets, calm and legible, holding a single bright specular point each. No needles, spines or fine growth anywhere near the eyes, and no lashes, whites or wet surface. Deep vitriol blue shading to pale aqua and clear, each facet catching a hard specular point. Hair keeps its real length and silhouette, grown as long bladed crystal. The garment carries through in the same growth. Likeness is critical and comes before the material. Frame her from the upper chest to the top of the head, facing us naturally with both eyes clearly visible. Her head occupies roughly 30% of the image height. Photographic and highly idealized - a real specimen in real light, strange and beautiful. Background: a crystal cave of deep organic rock with tunnels leading away, ethereal light from a hole above in the background, crystal formations in the walls. No held objects - no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.
use only 20 facets on the face skin.
do not turn stubble into a beard.`,
    avoid: `Avoid needle or spiked crystal around the eyes. Avoid real eyes, lashes or eye whites. Avoid crystals growing on a real person - the figure is crystal throughout. Avoid changing the hair. Avoid real skin or hair. Avoid a warm palette.`,
  },
  // crystallized: NEW. Replaces the rejected `salt_crystal`.

  sand_form: {
    id:    'sand_form',
    body:  `The subject is formed entirely from desert sand — a face and figure held for a moment in drifting dune, the whole mass loose grain all the way through with no skin, teeth or real hair anywhere. The lips, eyes and mouth are sand like everything else. The windward side is sharp and fully resolved; on the leeward side the wind has scooped a shallow cavity out of the cheek and temple, the edge crumbling and streaming off into the air in fine ribbons, the shoulder dissolving into the dune it rises from. Warm ochre, bone and pale gold, the low sun raking across and throwing the ripple texture into relief. The face is clearly this person while it lasts — brow, cheek and jaw carved by wind rather than hand. Hair keeps its real length and silhouette, streaming back as blown sand. Likeness is critical. Frame from mid-chest to the top of the head. Face should occupy 30% of the image. She faces us naturally with her head upright and both eyes clearly visible. Photographic and highly idealized — beautiful, quiet, already going. Background: windblown dunes at low sun, a sky bleached pale, heavily out of focus. Preserve natural facial character, asymmetry, lines and scars. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: `Avoid sand dusted over a real person. Avoid real skin, lips, teeth, eyes or hair. Avoid a solid sandstone carving — this is loose grain, mid-collapse. Avoid a symmetrical or fully intact face.`,
  },
  // sand_form: NEW. Distinct from `sandstone`, which is carved and permanent.


  // ── ANOTHER AGE ─────────────────────────────────────────────────

  deco_twenties: {
    id:    'deco_twenties',
    body:  `Transform the subject into a realistic romantic photograph of an aristocratic gentleman at an elegant 1926 hotel party. This is a photograph of THIS man in 1926 dress, not a period gentleman who resembles him. Likeness is essential: keep the shape and character of his face, his natural asymmetry, his real weight and build, and the micro gestures of his expression. Do not add weight and do not age him.

Dress him in a black dinner jacket with satin lapels, white wing-collar shirt, black bow tie and white silk pocket square. His hair is dressed to the period — worn back with a side part and a light pomade sheen — but it is HIS hairline, HIS hairstyle, HIS length and HIS colour underneath. Do not give him more hair than he has, do not lower his hairline, and do not prematurely grey him.

Frame from the stomach to the top of the head, shoulders three-quarter turned, facing camera with a calm expression and faint smile. He should belong completely to the period, never appearing modern in vintage costume.

Behind him, an opulent 1920s ballroom dissolves into mirrored panels, muted gold ornament, low amber lamps and cigarette haze, heavily out of focus with no other people visible.

Give the photograph a gently aged 1920s character: muted warm colour, restrained sepia-amber cast, slightly desaturated ivory skin, softened blacks, subtle grain, highlight bloom and gentle corner falloff. Retain subdued gold, tobacco and warm skin tones. It should feel like a beautifully preserved early colour photograph, not monochrome or a modern vintage filter.

Preserve natural facial structure, lines, scars and asymmetry. Remove temporary blemishes only. Never reshape, enlarge eyes or de-age. No held objects.`,
    avoid: null,
  },

  deco_twenties_woman: {
    id:    'deco_twenties_woman',
    body:  `Transform the subject into a realistic romantic photograph of an aristocratic woman at an elegant 1926 hotel party, preserving facial likeness and ethnicity. Dress her in an elegant beaded silk evening gown with restrained Art Deco jewelry. Hair styled in authentic 1920s finger waves or a softly sculpted bob. Likeness is essential.
Frame her from the upper chest to the top of the head. She faces us naturally with her head upright and both eyes clearly visible; her shoulders may relax slightly away from square. Her head occupies roughly 30% of the image height. A calm, self-possessed expression and faint smile. She should belong completely to the period, never appearing modern in vintage costume.
Behind her, an opulent 1920s ballroom dissolves into mirrored panels, muted gold ornament, low amber lamps and cigarette haze, heavily out of focus with no other people visible.
Give the photograph a gently aged 1920s character: muted warm color, restrained sepia-amber cast, slightly desaturated ivory skin, softened blacks, subtle grain, highlight bloom and gentle corner falloff. Retain subdued gold, tobacco and warm skin tones. It should feel like a beautifully preserved early color photograph, not monochrome or a modern vintage filter.
Preserve natural facial structure, lines, scars and asymmetry. Remove temporary blemishes only. Never reshape, enlarge eyes or de-age. No held objects.`,
    avoid: null,
  },
  // deco_twenties_woman: 07-30 body CONFIRMED as-is 08-01.

  elizabethan: {
    id:    'elizabethan',
    body:  `Transform the subject into a sumptuous romantic portrait of an aristocratic gentleman of the Elizabethan court, preserving his facial likeness and ethnicity. Dress him in richly woven velvet, silk and brocade in deep wine, aged black, muted emerald and tarnished gold, with an elaborate period lace ruff and restrained antique jewelry. Likeness is important. show subject from thighs to top of head. 
Age image with filters and reduce saturation of the subjects skin
He belongs completely to the period rather than appearing as a modern person in historical costume. Give him a natural, reserved courtly posture, shoulders slightly turned, head upright and facing us directly with both eyes clearly visible. His presence is noble, composed and self-possessed. Avoid modern portrait poses and contemporary fashion or glamour styling.
Photograph him deep inside an intimate Elizabethan manor chamber by dim firelight and candlelight, with dark carved oak, faded tapestries, aged plaster, heavy textiles and glimpses of leaded-glass windows disappearing into shadow. The room should feel inhabited, old and atmospheric rather than staged.
Give the entire photograph a softly aged, time-worn color character: faded wine red, aged black, tarnished gold, tobacco brown, warm umber and muted forest green. Slightly desaturated colors, lifted warm blacks, gentle amber haze, restrained contrast, subtle grain and softened highlights, as though the image itself has acquired centuries of patina. Deep velvety shadows and the uneven falloff of candlelight.
Romantic and intimate rather than theatrical or glamorous, like an old Elizabethan oil portrait somehow captured through a camera, imperfect, atmospheric and quietly luxurious.
No held objects. Worn jewelry is fine.`,
    avoid: null,
  },
  // elizabethan: Painted register, deliberately unlike the woman. Shortest costume body in the catalog. Closes a §8 gap.

  elizabethan_woman: {
    id:    'elizabethan_woman',
    body:  `Transform the subject into a lavish Elizabethan court portrait, preserving her facial likeness precisely. Dress her in an extravagant deep sapphire velvet court gown with elaborate antique-gold embroidery, pearl-strung bodice, cream lace cuffs and a magnificent sculptural lace ruff. Crown the silhouette with an ornate pearl-and-gold jewelled headdress, feathers and richly dressed period hair. Pose her facing us in a stately, reserved court portrait, head upright and both eyes clearly visible. Frame her closely while keeping the complete sculptural ruff and jeweled headdress visible. Her face remains large and central rather than being diminished by the costume. With the serene, self-possessed expression of a royal court portrait. Deep saturated sapphire, peacock blue, crimson accents, luminous pearl, ivory and antique gold dominate the image. Romantic painterly photography with luminous skin, rich directional candlelight, glowing golden highlights, deep velvety shadows and jewel-like color. An opulent Elizabethan great hall dissolves behind her into dark tapestries, carved wood, distant candlelight and warm amber bokeh. make the skin slightly pale Make the portrait sumptuous, theatrical and highly idealized, like an Elizabethan royal panel portrait brought vividly to life. Subtle aged photographic finish with softened blacks, warm highlights and gentle painterly grain while retaining saturated color and exquisite detail. Preserve the subject's face, age, ethnicity, proportions and natural asymmetry. age the photo with filters so it feels more like a painterly photo and older No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings. expression to be more in period, stately, reserved`,
    avoid: null,
  },
  // elizabethan_woman: First captured body for this id. Closes a §8 gap.

  persian_court: {
    id:    'persian_court',
    body:  `Transform the subject into a sumptuous romantic portrait of a Persian nobleman of the Safavid court, preserving his facial likeness and ethnicity. Dress him in richly woven crimson, madder red and tarnished-gold brocade, layered period garments, a jeweled sash, restrained antique jewelry and an elegant Safavid turban. Likeness is important.
Likeness is essential. maintain expression, micro gestures, imperfections. do not introduce body imperfections.
Do not modify body or head shape to suit period. DO NOT INCREASE WEIGHT
He belongs completely to the period, with a natural, reserved courtly posture and quiet, self-possessed expression. Avoid modern posing and contemporary styling.
Photograph him in an intimate Safavid palace chamber by dim oil-lamp and candlelight, with carved plaster, faded Persian textiles, dark wood and intricate tilework disappearing into shadow.
face should occupy at least 15% of the image. frame from thighs to top of head plus 20% margin above head and sides.
Give the photograph a softly aged, time-worn character: faded crimson, tarnished gold, tobacco brown, warm umber and muted lapis. Slightly desaturated skin and colors, warm lifted blacks, amber haze, subtle grain and softened highlights. Deep velvety shadows with uneven flame falloff.
Romantic and intimate rather than theatrical, like an old Persian court portrait somehow captured through a camera, imperfect, atmospheric and quietly luxurious.
Period objects may be held — a book, a scroll, a cup, prayer beads, a flower. Nothing modern.`,
    avoid: null,
  },
  // persian_court: 07-30 body CONFIRMED as-is 08-01. A matched rewrite was authored and REJECTED — do not resurrect.

  persian_court_woman: {
    id:    'persian_court_woman',
    body:  `Transform the subject into a sumptuous romantic photograph of a Persian noblewoman of the Safavid court, preserving her facial likeness and ethnicity. Dress her in rich crimson and gold brocade, layered pearls, delicate gold jewelry, and a fine silk veil flowing from a small jeweled cap, with her hair falling loosely beneath it.
make the subject a Persian noblewoman of the Safavid court, photographed by available lamplight — real skin texture, shallow depth of field, the falloff of a single flame.
Graceful three-quarter pose, with her face turned naturally toward us and both eyes clearly visible. Frame her closely from the upper chest to the top of the head, keeping her face large and dominant in the image. Serene expression. Luminous warm skin, soft romantic light, glowing highlights and deep velvety shadows. An opulent Safavid palace interior dissolves behind her into warm lamplight and golden bokeh. Rich crimson, antique gold and warm umber, softly aged and painterly. Luxurious, romantic and highly idealized, like a historic Persian oil portrait brought vividly to life. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: null,
  },
  // persian_court_woman: supersedes 07-30 version

  renaissance_woman: {
    id:    'renaissance_woman',
    body:  `make the subject a realistic photo of a Renaissance noblewoman. warm earth palette of umber, ochre, deep red and black. velvet gown with a squared low neckline over a fine linen chemise, full sleeves tied at the shoulder with the chemise puffing through the lacing, hair parted at the centre and dressed with a fine pearl net, a single gold chain. no ruff. Woman facing forward, head upright and both eyes clearly visible, with the shoulders only gently relaxed rather than strongly turned. Zoom in for an upper-torso portrait. Her head should occupy roughly 30% of the image height. calm, settled expression. do not modify ethnicity. Background: a Renaissance interior — a plastered wall in warm ochre, a carved walnut chest, a heavy tapestry with faded figures, a leaded window off to the left throwing one shaft of light. deep shadow, warm dim air, slightly out of focus. Flattering soft key light, shadow separating jaw from neck. Clear the skin — blemishes, spots and blotchiness go. Keep permanent structure: lines, scars and the natural asymmetry of the face. Add nothing that is not in the source. Never reshape, enlarge eyes, correct asymmetry or de-age. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.
desaturate skin colors 15% and add a filter to age the image slightly
The likeness is essential. Maintain micro facial gestures, imperfections, changes in symmetry. all the characteristics that make this person this person. The hair should be organically faithful in messy or organized condition.`,
    avoid: null,
  },
  // renaissance_woman: logged 08-02 from Rich. §1.3 tail expanded inline per bodies-are-whole.

  samurai: {
    id:    'samurai',
    body:  `Professional cinematic portrait of a male samurai in authentic Edo-period armor, layered red lacquered lamellar plates and thick silk lacing, with the convincing weight, wear and imperfection of real historical armor. Hair naturally arranged beneath the helmet.
use foreshortening and strong dynamic lighting. age the photo with filters. reduce saturation on skin tones.
Strong late-afternoon sunlight sweeps across him from the side, sculpting the face and armor with luminous highlights and deep expressive shadows.
Photographic realism with the richness and visual poetry of a great painted portrait — atmospheric, tactile and subtly painterly without becoming an illustration. Rich restrained color, beautiful falloff, shallow depth of field, softly impressionistic Japanese setting. Idealized and striking while remaining completely believable as a photograph. Preserve facial likeness and permanent features. Frame from mid-chest to the top of the head, facing us directly with both eyes clearly visible, the armor and expression dominant against the softly blurred setting. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: null,
  },
  // samurai: FIRST captured body for this id. Closes the last §8 no-prompt gap. Red/blue pair split is now deliberate; §9 item 11 CLOSED.

  samurai_woman: {
    id:    'samurai_woman',
    body:  `Professional cinematic portrait of a female samurai in authentic Edo-period blue lacquered armor, layered lamellar plates and thick silk lacing, with the convincing weight, wear and imperfection of real historical armor. frame subject from thighs to top of helmet. Subject is drawing a period bow and has quiver on back with beautiful white fletched feathers. Hair tied beneath the helmet with a few loose strands escaping. use foreshortening and strong dynamic lighting. age the photo with filters Strong late-afternoon sunlight sweeps across her from the side, sculpting the face and armor with luminous highlights and deep expressive shadows. Photographic realism with the richness and visual poetry of a great painted portrait — atmospheric, tactile and subtly painterly without becoming an illustration. Rich restrained color, beautiful falloff, shallow depth of field, softly impressionistic background. Idealized and striking while remaining completely believable as a photograph. Preserve facial likeness and permanent features. Worn jewellery is fine: necklaces, earrings, piercings. subject has a strong focused expression. Use high constrast dramatic lighting. Show strain in the arms and face from drawing the bow.
desaturate the subjects skin tone by 15%. run a filter to antique the photo by 10%`,
    avoid: null,
  },
  // samurai_woman: supersedes 07-30 documentary version, and an intermediate 08-01 spear version

  victorian: {
    id:    'victorian',
    body:  `Transform the subject into a lavish Victorian aristocratic portrait, preserving his facial likeness precisely. Dress him in a dramatic deep teal velvet frock coat, richly patterned jewel-toned silk waistcoat, cream silk cravat with an ornate turquoise and gold pin, gold watch chain, and an elegant tall silk top hat. Subtle gold embroidery and luxurious period detailing.
He faces us in a graceful formal portrait, head upright and both eyes clearly visible, with a calm, composed expression. Frame generously enough to preserve the tall silk top hat while keeping his face large and dominant in the image. Deep saturated teal, peacock blue, burgundy, turquoise and antique gold dominate the portrait. Romantic painterly photography with luminous warm skin, rich directional light, glowing gold highlights, deep velvety shadows and jewel-like color. An opulent Victorian interior dissolves behind him into dark teal, warm amber and golden bokeh.
Make the portrait sumptuous, theatrical and slightly idealized, like a richly painted Victorian society portrait brought to life. Give the image a subtle aged photographic finish with softened blacks, warm highlights and gentle painterly grain, while retaining saturated color and luminous detail.
Preserve the subject's face, age, proportions and natural asymmetry. Refine temporary skin imperfections without changing his identity. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: null,
  },
  // victorian: supersedes 07-30 parlour version

  victorian_woman: {
    id:    'victorian_woman',
    body:  `Transform the subject into a sumptuous Victorian aristocratic portrait, preserving her facial likeness precisely. Dress her in an extravagant jewel-toned silk gown with elaborate gold embroidery, cream lace, turquoise gemstones and an ornate wide-brimmed hat overflowing with flowers, lace and sweeping feathers. Hair elegantly pinned with soft curls framing the face.
She faces us in a graceful formal portrait, head upright and both eyes clearly visible, with a soft, composed expression. Frame generously enough to preserve the extraordinary hat and feathers while keeping her face large and dominant in the image, her head and hat together filling the upper portion of the composition. Rich teal, turquoise, ivory and antique gold throughout. Romantic painterly photography with luminous warm skin, soft directional window light, glowing highlights, deep velvety shadows and shallow depth of field. An opulent Victorian interior dissolves softly behind her into jewel-toned color and golden bokeh. Luxurious, romantic and idealized, like a Victorian oil portrait brought vividly to life.
use a color palette and filter to age the photograph slightly so it doesnt feel brand new
Preserve the subject's face, age, proportions and natural asymmetry. Refine temporary skin imperfections without changing her identity. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: null,
  },
  // victorian_woman: supersedes 07-30 authored parlour version

  wild_west_woman: {
    id:    'wild_west_woman',
    body:  `make the subject a realistic photo of a frontier woman of the American West, 1880s. muted palette of dust, tobacco brown, faded indigo and oxblood — low in contrast, no clean whites, everything worn and sun-faded. a high-collared calico bodice buttoned to the throat, a small cameo at the collar, a wool shawl over the shoulders. hair pinned up but loosening, strands falling around the face. Woman facing front, head upright and both eyes clearly visible, with only a gentle three-quarter turn of the shoulders. Frame from the upper chest to the top of the head, with her head occupying roughly 30% of the image height. calm, settled expression, weathered skin. do not modify ethnicity. Likeness is essential. Background: a saloon back room — plank walls, a stove, bottles on a shelf, one dirty window off to the left. deep shadow, warm dim light falling off fast. heavily out of focus, only shapes and glow readable. Flattering soft key light, shadow separating jaw from neck. Clear the skin — blemishes, spots and blotchiness go. Keep permanent structure: lines, scars and the natural asymmetry of the face. Add nothing that is not in the source. Never reshape, enlarge eyes, correct asymmetry or de-age. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: null,
  },
  // wild_west_woman: logged 08-02 from Rich. §1.3 tail expanded inline per bodies-are-whole.

  // ── NEW HISTORICAL COSTUMES, 2026-11-11 ─────────────────────────────

  southern_belle: {
    id:    'southern_belle',
    body:  `Transform the subject into an elegant Southern belle of the American Civil War era, preserving her facial likeness precisely. Dress her in a magnificent 1860s ball gown with a sweeping hoop skirt, fitted pointed bodice, delicate lace neckline, elaborate puffed sleeves and luxurious layers of silk and satin. Rich emerald green, deep burgundy, champagne ivory and antique gold create a sumptuous period palette. Her hair is styled in an elegant center-parted arrangement with soft ringlets and delicate floral ornaments. Add tasteful pearl earrings and a fine cameo necklace. She faces us in a graceful three-quarter-length society portrait, head upright and both eyes clearly visible, with a poised, quietly confident expression. Frame generously enough to reveal the magnificent gown while keeping her face prominent and recognizable. Romantic painterly photography with luminous warm skin, rich directional light, glowing silk highlights, deep velvety shadows and jewel-like color. An elegant antebellum mansion interior with sweeping curtains, ornate furnishings and warm afternoon sunlight dissolves behind her into amber, emerald and golden bokeh. Make the portrait sumptuous, theatrical and slightly idealized, like a richly painted 1860s Southern society portrait brought to life. Give the image a subtle aged photographic finish with softened blacks, warm highlights and gentle painterly grain, while retaining saturated color and luminous detail.
Preserve the subject's face, age, proportions and natural asymmetry. Refine temporary skin imperfections without changing identity. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: null,
  },

  union_soldier: {
    id:    'union_soldier',
    body:  `Transform the subject into a distinguished Union Army soldier of the American Civil War, preserving his facial likeness precisely. Dress him in an authentic deep navy blue Union military frock coat with polished brass eagle buttons, a high standing collar, period shoulder insignia, a leather crossbelt and a traditional dark blue military kepi with a brass insignia. Rich indigo, midnight blue, weathered leather and antique brass dominate the portrait. His uniform is impeccably detailed yet subtly worn, suggesting a seasoned soldier with dignity and resolve. He faces us in a commanding formal military portrait, head upright and both eyes clearly visible, with a steady, courageous expression. Frame from the waist upward, preserving his military cap while keeping his face large and dominant. Cinematic historical portrait photography with luminous natural skin, dramatic directional sunlight, glowing brass highlights, deep blue shadows and rich atmospheric contrast. A Civil War encampment with canvas tents, distant soldiers and soft drifting campfire smoke dissolves behind him into muted blue, amber and golden haze. Make the portrait heroic, dignified and slightly idealized, like a richly colorized nineteenth-century military portrait brought to life. Give the image a subtle aged photographic finish with softened blacks, warm highlights and delicate period photographic grain, while retaining saturated color and luminous detail.
Preserve the subject's face, age, proportions and natural asymmetry. Refine temporary skin imperfections without changing identity. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: null,
  },

  rosie_the_riveter: {
    id:    'rosie_the_riveter',
    body:  `Transform the subject into an iconic World War II-era American factory worker inspired by Rosie the Riveter, preserving her facial likeness precisely. Dress her in a richly colored 1940s navy blue denim work shirt with rolled-up sleeves, a fitted waist and authentic industrial stitching. Her hair is swept up beneath a vivid red bandana with small white polka dots, tied in the unmistakable Rosie the Riveter style. Subtle vintage makeup, softly defined brows and classic 1940s red lipstick complete the look. Deep industrial blue, vibrant crimson, warm golden yellow and burnished steel dominate the portrait. She faces us in a confident, spirited portrait, head upright and both eyes clearly visible, with a determined yet inviting expression. One arm is bent in the iconic Rosie the Riveter flexed-bicep pose, her fist raised beside her head without obscuring her face. Frame generously enough to preserve the entire gesture while keeping her face large and dominant. Bold cinematic portrait photography with luminous warm skin, dramatic directional light, glowing golden highlights, rich saturated colors and deep velvety shadows. A bustling 1940s aircraft factory with riveted aluminum fuselages, industrial beams and warm overhead lights dissolves behind her into amber, steel blue and golden bokeh. Make the portrait empowering, theatrical and slightly idealized, like a beautifully colorized World War II propaganda poster brought to life as a luxurious photographic portrait. Give the image a subtle vintage photographic finish with softened blacks, warm highlights and gentle period grain, while retaining saturated color and luminous detail. No typography, slogans, lettering or graphic poster borders.
Preserve the subject's face, age, proportions and natural asymmetry. Refine temporary skin imperfections without changing identity. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: null,
  },

  wwii_soldier: {
    id:    'wwii_soldier',
    body:  `Transform the subject into a heroic American infantry soldier of World War II, preserving his facial likeness precisely. Dress him in an authentic 1944 U.S. Army olive drab field jacket with rugged military stitching, period-correct insignia, khaki wool shirt, canvas webbing and weathered leather equipment straps. A classic olive green M1 steel combat helmet sits naturally on his head, its distinctive silhouette fully visible. His uniform shows subtle signs of service with lightly worn fabric, realistic creases and traces of battlefield dust. Deep olive green, military khaki, weathered bronze, smoky blue and warm amber dominate the portrait. He faces us in a commanding waist-up military portrait, head upright and both eyes clearly visible, with a steady, courageous and quietly determined expression. Frame generously enough to preserve the entire combat helmet while keeping his face large and dominant. Cinematic historical portrait photography with luminous natural skin, rich directional light, glowing amber highlights, deep atmospheric shadows and beautifully detailed military textures. A World War II European countryside setting with distant military vehicles, stone buildings and soft drifting smoke dissolves behind him into muted olive, smoky blue and golden haze. Make the portrait heroic, cinematic and slightly idealized, like a beautifully colorized 1940s wartime photograph brought to life with the richness of a classic Hollywood war epic. Give the image a subtle aged photographic finish with softened blacks, warm highlights and gentle period grain, while retaining saturated color and luminous detail. The atmosphere conveys courage, resilience and historical authenticity without depicting violence or combat.
Preserve the subject's face, age, proportions and natural asymmetry. Refine temporary skin imperfections without changing identity. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: null,
  },

  egyptian_queen: {
    id:    'egyptian_queen',
    body:  `Transform the subject into a magnificent royal queen of Ancient Egypt, preserving her facial likeness precisely. Dress her in an exquisite ivory linen gown with a richly ornamented turquoise, lapis lazuli and gold broad collar, intricate golden arm cuffs, delicate jeweled bracelets and an elaborate ceremonial belt. An elegant golden Egyptian crown with a rearing cobra emblem rests above her beautifully styled dark hair, with fine gold and turquoise ornaments framing her face. Dramatic Egyptian-inspired eyeliner enhances her eyes without altering their natural shape or identity. Deep lapis blue, brilliant turquoise, luminous ivory, rich emerald and radiant antique gold dominate the portrait. She faces us in a regal formal portrait, head upright and both eyes clearly visible, with a serene, powerful and quietly commanding expression. Frame generously enough to preserve the elaborate royal crown while keeping her face large and dominant. Luxurious cinematic portrait photography with luminous warm skin, rich directional sunlight, glowing gold highlights, deep velvety shadows and jewel-like color. A magnificent ancient Egyptian palace with towering sandstone columns, intricate hieroglyphic carvings, golden architectural details and glimpses of the Nile dissolves behind her into warm amber, turquoise and golden haze. Make the portrait sumptuous, majestic and slightly idealized, like a richly painted portrait of an Egyptian queen brought to life. Give the image a subtle timeless photographic finish with softened blacks, warm highlights and gentle painterly grain, while retaining saturated color and luminous detail. The result should feel historically inspired, extraordinarily luxurious and unmistakably royal, never like a modern theatrical costume.
Preserve the subject's face, age, proportions and natural asymmetry. Refine temporary skin imperfections without changing identity. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: null,
  },

  egyptian_pharaoh: {
    id:    'egyptian_pharaoh',
    body:  `Transform the subject into a magnificent pharaoh of Ancient Egypt, preserving his facial likeness precisely. Dress him in an opulent royal ensemble featuring a broad ceremonial collar of lapis lazuli, turquoise, carnelian and hammered gold, a finely pleated ivory linen garment and an intricately decorated golden chest ornament. Crown him with a spectacular blue-and-gold striped nemes headdress featuring a golden cobra emblem at the forehead, its distinctive royal silhouette framing his face without obscuring his features. Add richly engraved golden arm cuffs and exquisite ancient Egyptian craftsmanship throughout. Deep royal blue, brilliant turquoise, luminous ivory, carnelian red and radiant antique gold dominate the portrait. He faces us in a commanding formal royal portrait, head upright and both eyes clearly visible, with a calm, powerful and timeless expression. Frame generously enough to preserve the entire royal headdress while keeping his face large and dominant. Luxurious cinematic portrait photography with luminous warm skin, dramatic directional sunlight, glowing golden highlights, deep velvety shadows and jewel-like color. A monumental ancient Egyptian temple with towering sandstone pillars, carved hieroglyphics, colossal statues and warm desert sunlight dissolves behind him into amber, lapis blue and golden atmospheric haze. Make the portrait majestic, theatrical and slightly idealized, like a magnificent royal portrait of a living pharaoh. Give the image a subtle timeless photographic finish with softened blacks, warm highlights and gentle painterly grain, while retaining saturated color and luminous detail. The result should convey extraordinary wealth, divine kingship and historical grandeur without resembling a modern costume or museum mannequin.
Preserve the subject's face, age, proportions and natural asymmetry. Refine temporary skin imperfections without changing identity. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: null,
  },

  fabulous_fifties_woman: {
    id:    'fabulous_fifties_woman',
    body:  `Transform the subject into a glamorous 1950s American sock-hop sweetheart, preserving her facial likeness precisely. Dress her in a beautiful cherry-red and ivory 1950s ensemble featuring a fitted short-sleeved blouse with a sweetheart neckline, a dramatically flared full-circle poodle skirt with delicate embroidered detailing, a wide cinched belt and a soft silk scarf tied elegantly around her neck. Her hair is styled in glossy 1950s curls with a playful ribbon or matching headband. Classic winged eyeliner, softly defined brows and vibrant cherry-red lipstick complete the look. Candy-apple red, pastel turquoise, creamy ivory, bubblegum pink and polished chrome dominate the portrait. She faces us in a cheerful, confident three-quarter-length portrait, head upright and both eyes clearly visible, with a radiant, playful expression and a natural, engaging smile. Frame generously enough to reveal the beautiful silhouette of her full skirt while keeping her face prominent and recognizable. Vibrant cinematic portrait photography with luminous warm skin, rich directional light, sparkling chrome highlights, soft flattering shadows and beautifully saturated retro color. A fabulous 1950s American diner with turquoise vinyl booths, glowing neon accents, checkerboard flooring, a vintage jukebox and gleaming chrome details dissolves behind her into pastel pink, turquoise and warm golden bokeh. Make the portrait joyful, glamorous and slightly idealized, like a richly colorized 1950s fashion advertisement brought to life with the polish of classic Hollywood photography. Give the image a subtle vintage photographic finish with softened blacks, warm highlights and gentle period grain, while retaining saturated color and luminous detail. The result should feel authentic, stylish and irresistibly nostalgic rather than like a novelty Halloween costume.
Preserve the subject's face, age, proportions and natural asymmetry. Refine temporary skin imperfections without changing identity. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: null,
  },

  fabulous_fifties_man: {
    id:    'fabulous_fifties_man',
    body:  `Transform the subject into a charismatic 1950s American rock-and-roll heartthrob, preserving his facial likeness precisely. Dress him in an iconic fitted black leather motorcycle jacket with polished silver zippers, a crisp ivory crew-neck T-shirt and dark indigo denim jeans with authentic 1950s tailoring. His hair is styled in a beautifully sculpted vintage pompadour with a subtle glossy finish, adapted naturally to his existing hairline and hair texture. The leather jacket has rich, supple texture with realistic folds and gleaming chrome hardware. Deep midnight black, cherry red, turquoise, polished silver and warm amber dominate the portrait. He faces us in a confident, relaxed three-quarter-length portrait, head upright and both eyes clearly visible, with a charismatic, slightly rebellious expression and a subtle, knowing smile. His posture is casual and effortlessly cool, with his shoulders relaxed and his hands resting naturally outside the primary portrait area. Frame generously enough to reveal the iconic leather jacket and vintage denim while keeping his face large and dominant. Cinematic 1950s Hollywood portrait photography with luminous natural skin, rich directional light, glowing chrome highlights, deep velvety shadows and beautifully saturated retro color. A classic American drive-in diner with gleaming vintage automobiles, turquoise neon, red vinyl seating and warm evening lights dissolves behind him into cherry red, electric turquoise and golden bokeh. Make the portrait stylish, cinematic and slightly idealized, like a legendary 1950s rock-and-roll movie star captured in a beautifully restored Technicolor publicity photograph. Give the image a subtle vintage photographic finish with softened blacks, warm highlights and gentle period grain, while retaining saturated color and luminous detail. The result should feel effortlessly cool, authentic and nostalgic rather than like a modern theatrical costume.
Preserve the subject's face, age, proportions and natural asymmetry. Refine temporary skin imperfections without changing identity. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: null,
  },

  disco_queen: {
    id:    'disco_queen',
    body:  `Transform the subject into a dazzling 1970s disco queen at the height of the glamorous disco era, preserving her facial likeness precisely. Dress her in a spectacular shimmering metallic gold and champagne sequined halter-neck jumpsuit with a plunging neckline, fitted waist and dramatically flared legs. The fabric sparkles with thousands of tiny reflective details, capturing the extravagant glamour of Studio 54. Her hair is styled in luxurious, voluminous 1970s feathered waves, adapted naturally to her existing hair length and texture. Add dramatic gold hoop earrings, layered delicate gold necklaces and glamorous period-inspired makeup with luminous bronze eyeshadow, softly defined lashes and glossy lips. Rich metallic gold, electric purple, deep magenta, sapphire blue and warm amber dominate the portrait. She faces us in a glamorous, confident three-quarter-length portrait, head upright and both eyes clearly visible, with a radiant, playful expression and an irresistible sense of confidence. Her pose is relaxed yet dynamic, with a subtle suggestion of movement in her shoulders and flowing outfit. Frame generously enough to reveal the spectacular sequined jumpsuit and dramatic flared silhouette while keeping her face prominent and recognizable. Luxurious cinematic portrait photography with luminous warm skin, dazzling reflected highlights, rich directional lighting, deep velvety shadows and intensely saturated jewel-like color. An extravagant 1970s discotheque with a magnificent mirrored disco ball, glowing dance floor, atmospheric haze and sparkling colored lights dissolves behind her into purple, magenta, gold and electric blue bokeh. Make the portrait sumptuous, theatrical and slightly idealized, like a legendary 1970s disco superstar captured in an extravagant vintage fashion editorial. Give the image a subtle vintage photographic finish with softened blacks, warm highlights and gentle analog film grain, while retaining saturated color and luminous detail. The result should feel glamorous, exuberant and authentically 1970s rather than like a modern Halloween costume.
Preserve the subject's face, age, proportions and natural asymmetry. Refine temporary skin imperfections without changing identity. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: null,
  },

  disco_king: {
    id:    'disco_king',
    body:  `Transform the subject into a charismatic 1970s disco king at the height of the glamorous nightclub era, preserving his facial likeness precisely. Dress him in an extravagant tailored ivory three-piece disco suit featuring dramatically wide peak lapels, a fitted vest, sharply flared trousers and a luxurious deep burgundy satin shirt with an open butterfly collar. The jacket has subtle pearlescent texture and impeccable period tailoring, complemented by a tasteful gold chain necklace and a decorative vintage belt buckle. His hair is styled in a fashionable 1970s feathered or softly swept-back arrangement, adapted naturally to his existing hairline, hair length and texture. Creamy ivory, deep burgundy, antique gold, electric violet and sapphire blue dominate the portrait. He faces us in a commanding, effortlessly stylish three-quarter-length portrait, head upright and both eyes clearly visible, with a confident, charismatic expression and a subtle, knowing smile. His posture is relaxed and self-assured, with one shoulder slightly angled and a natural sense of rhythm and movement. Frame generously enough to reveal the magnificent wide-lapel suit and flared silhouette while keeping his face large and dominant. Cinematic 1970s fashion photography with luminous natural skin, dramatic directional lighting, glowing satin highlights, deep velvety shadows and richly saturated nightclub color. An opulent 1970s discotheque with a glittering mirrored disco ball, illuminated dance floor, polished chrome accents and atmospheric colored spotlights dissolves behind him into violet, amber, burgundy and golden bokeh. Make the portrait glamorous, theatrical and slightly idealized, like a legendary 1970s disco icon captured in a beautifully restored vintage album-cover photograph. Give the image a subtle vintage photographic finish with softened blacks, warm highlights and gentle analog film grain, while retaining saturated color and luminous detail. The result should feel sophisticated, magnetic and authentically 1970s rather than like a novelty costume.
Preserve the subject's face, age, proportions and natural asymmetry. Refine temporary skin imperfections without changing identity. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: null,
  },

  viking_shieldmaiden: {
    id:    'viking_shieldmaiden',
    body:  `Transform the subject into a magnificent Viking shieldmaiden of the Norse Age, preserving her facial likeness precisely. Dress her in an exquisite deep forest green wool tunic beneath a richly embroidered burgundy apron dress, fitted with ornate bronze tortoise brooches, intricate silver chains and a beautifully crafted leather belt. A luxurious dark fur-trimmed cloak drapes across her shoulders, secured with an elaborate Norse silver clasp. Her hair is styled in intricate Viking braids woven with delicate silver ornaments and small decorative beads, adapted naturally to her existing hair length and texture. Add an elegant silver torque necklace and finely engraved Norse jewelry. Deep forest green, rich burgundy, weathered bronze, icy sapphire blue and antique silver dominate the portrait. She faces us in a commanding three-quarter-length portrait, head upright and both eyes clearly visible, with a fierce yet composed expression conveying courage, independence and quiet authority. Her posture is proud and confident, with shoulders relaxed and her magnificent fur-trimmed cloak framing her silhouette. Frame generously enough to reveal the elaborate braided hairstyle, richly detailed clothing and luxurious fur while keeping her face large and dominant. Cinematic historical portrait photography with luminous natural skin, dramatic directional light, glowing silver highlights, deep velvety shadows and richly saturated Nordic color. A spectacular Viking settlement beside a dramatic Scandinavian fjord, with carved wooden longhouses, distant dragon-prowed longships, towering mountains and atmospheric northern mist, dissolves behind her into icy blue, emerald green and warm golden haze. Make the portrait majestic, theatrical and slightly idealized, like a legendary Norse shieldmaiden captured in an extraordinarily beautiful historical epic. Give the image a subtle aged photographic finish with softened blacks, warm highlights and gentle painterly grain, while retaining saturated color and luminous detail. The result should feel powerful, authentic and richly atmospheric rather than like a fantasy Halloween costume. Avoid horned helmets, exaggerated fantasy armor and modern styling.
Preserve the subject's face, age, proportions and natural asymmetry. Refine temporary skin imperfections without changing identity. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: null,
  },

  viking_warrior: {
    id:    'viking_warrior',
    body:  `Transform the subject into a legendary Viking warrior and Norse chieftain of the Viking Age, preserving his facial likeness precisely. Dress him in a magnificent deep charcoal wool tunic beneath an intricately crafted chainmail byrnie, secured with a richly decorated leather belt featuring ornate bronze and silver fittings. A dramatic dark brown fur-trimmed cloak drapes across his broad shoulders, fastened with an elaborate silver Norse brooch. Add beautifully engraved leather bracers, subtle knotwork embroidery and authentic Viking craftsmanship throughout. His hair is styled in rugged, naturally flowing or partially braided Norse fashion, adapted to his existing hairline and hair texture. If he has facial hair, preserve its natural shape while giving it a subtly groomed Viking appearance. Deep charcoal, weathered bronze, rich oxblood red, icy steel blue and antique silver dominate the portrait. He faces us in a commanding waist-up portrait, head upright and both eyes clearly visible, with a steady, courageous and quietly formidable expression. His posture is proud and powerful, with his shoulders framed by the magnificent fur cloak and intricately detailed chainmail. Frame generously enough to preserve his hairstyle and reveal the richly textured warrior attire while keeping his face large and dominant. Epic cinematic historical portrait photography with luminous natural skin, dramatic directional light, glowing bronze and silver highlights, deep velvety shadows and richly saturated Nordic color. A breathtaking Scandinavian fjord with towering mist-covered mountains, dark wooden Viking longships, carved timber halls and dramatic storm clouds pierced by warm golden sunlight dissolves behind him into icy blue, deep emerald and glowing amber haze. Make the portrait heroic, majestic and slightly idealized, like a legendary Viking chieftain captured in an extraordinarily beautiful historical epic. Give the image a subtle aged photographic finish with softened blacks, warm highlights and gentle painterly grain, while retaining saturated color and luminous detail. The result should feel rugged, noble and historically inspired rather than like an exaggerated fantasy warrior. Avoid horned helmets, oversized fantasy armor, excessive dirt, battle wounds and modern styling.
Preserve the subject's face, age, proportions and natural asymmetry. Refine temporary skin imperfections without changing identity. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: null,
  },

  roman_empress: {
    id:    'roman_empress',
    body:  `Transform the subject into a magnificent Roman empress at the height of the Roman Empire, preserving her facial likeness precisely. Dress her in an exquisite flowing ivory silk stola with delicate golden embroidery, elegantly draped beneath a luxurious deep imperial purple palla cascading across her shoulders. The fabric features richly woven borders, intricate classical motifs and luminous folds of fine silk. Adorn her with an elaborate antique gold necklace set with emeralds, garnets and pearls, magnificent gold drop earrings, delicate golden arm cuffs and a beautifully crafted imperial diadem of golden laurel leaves and precious gemstones. Her hair is styled in an elaborate Roman imperial arrangement with elegant sculpted curls and intricately braided sections, adapted naturally to her existing hair length and texture. Rich imperial purple, luminous ivory, emerald green, deep garnet and radiant antique gold dominate the portrait. She faces us in a regal three-quarter-length portrait, head upright and both eyes clearly visible, with a serene, intelligent and quietly commanding expression. Her posture is graceful and dignified, with the magnificent purple drapery framing her silhouette. Frame generously enough to preserve the elaborate imperial hairstyle and golden diadem while keeping her face large and dominant. Luxurious cinematic portrait photography with luminous warm skin, rich directional sunlight, glowing golden highlights, deep velvety shadows and jewel-like color. An opulent Roman imperial palace with towering marble columns, richly colored frescoes, intricate mosaic floors, gilded architectural details and glimpses of sunlit Mediterranean gardens dissolves behind her into warm amber, imperial purple and golden bokeh. Make the portrait sumptuous, majestic and slightly idealized, like a magnificent painted portrait of a Roman empress brought to life. Give the image a subtle timeless photographic finish with softened blacks, warm highlights and gentle painterly grain, while retaining saturated color and luminous detail. The result should convey extraordinary elegance, imperial wealth and historical grandeur rather than resembling a modern theatrical costume. Avoid fantasy crowns, medieval clothing, modern fashion and exaggerated theatrical makeup.
Preserve the subject's face, age, proportions and natural asymmetry. Refine temporary skin imperfections without changing identity. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: null,
  },

  roman_general: {
    id:    'roman_general',
    body:  `Transform the subject into a magnificent Roman general and imperial commander at the height of the Roman Empire, preserving his facial likeness precisely. Dress him in an elaborate ceremonial bronze and gold muscle cuirass featuring beautifully sculpted classical reliefs, intricate military ornamentation and richly engraved decorative borders. Beneath the armor, a deep crimson military tunic and finely detailed leather pteruges create an authentic Roman silhouette. A luxurious imperial red wool cloak drapes dramatically across one shoulder, secured with an ornate golden military brooch. Add beautifully crafted bronze shoulder fittings, subtle military decorations and a dignified golden laurel wreath resting naturally upon his head. The polished bronze armor reflects warm sunlight with extraordinary richness and detail. Deep imperial crimson, burnished bronze, antique gold, warm ivory and rich Mediterranean blue dominate the portrait. He faces us in a commanding waist-up military portrait, head upright and both eyes clearly visible, with a steady, courageous and quietly authoritative expression. His posture is proud and composed, with the magnificent crimson cloak framing his shoulders and the elaborate ceremonial armor prominently displayed. Frame generously enough to preserve the golden laurel wreath and richly detailed armor while keeping his face large and dominant. Epic cinematic historical portrait photography with luminous natural skin, dramatic directional sunlight, glowing bronze and golden highlights, deep velvety shadows and richly saturated classical color. A monumental ancient Roman setting with towering marble columns, triumphal arches, imperial standards, magnificent stone architecture and distant views of the Roman Forum dissolves behind him into warm amber, crimson and golden atmospheric haze. Make the portrait heroic, majestic and slightly idealized, like a legendary Roman commander captured in an extraordinarily beautiful historical epic. Give the image a subtle aged photographic finish with softened blacks, warm highlights and gentle painterly grain, while retaining saturated color and luminous detail. The result should convey military authority, classical grandeur and imperial prestige rather than resembling a fantasy gladiator or modern theatrical costume. Avoid gladiator helmets, fantasy armor, excessive weaponry, battle wounds and modern styling.
Preserve the subject's face, age, proportions and natural asymmetry. Refine temporary skin imperfections without changing identity. No held objects — no cups, glasses, phones, books, tools, watches or eyewear. Worn jewellery is fine: necklaces, earrings, piercings.`,
    avoid: null,
  },

}

// ── ACCESSORS ────────────────────────────────────────────────────────────────

export function hasBody(id: string): boolean {
  return Object.prototype.hasOwnProperty.call(EFFECT_BODIES, id)
}

export function getBody(id: string): EffectBody {
  const b = EFFECT_BODIES[id]
  if (!b) throw new Error(`No prompt body for effect id: ${id}`)
  return b
}

export function listBodyIds(): string[] {
  return Object.keys(EFFECT_BODIES)
}

/** The only prompt builder Portraits needs. Body verbatim, avoid appended on
 *  its own line if present. No blocks, no universal stack, no interpolation. */
export function buildEffectPrompt(id: string): string {
  const b = getBody(id)
  return b.avoid ? `${b.body}\n\n${b.avoid}` : b.body
}