# LITEN & Co. — Portraits December review implementation
## Authoritative handoff for CC

Implement Rich's December 19–20 portrait review. The companion JSON contains 25 effect-ID records (including gender-specific IDs and the new Mini Figure), approved prompt transcriptions and model assignments. This is an implementation request, not another proposal or regeneration exercise. Work against the actual current repository and report the checked-out commit. Preserve existing work. Do not deploy without separate authorization.

### 1. Import Rich's manually approved previews

Source folder:
```
E:\LITEN Artwork Library\portraits\
```

- Scan the actual flat directory. A terminal `_selected` suffix is Rich's approval and replacement instruction. Also recognize existing `__selected` naming, but do not guess which is preferred if both differ.
- Example: `bronze_M_selected.jpg` replaces the active male Bronze preview; `bronze_F_selected.jpg` replaces the female preview. The same convention applies to all selected files, not just examples in the manifest. Respect actual image format, extension, gender, effect and any existing size/ratio suffix.
- Prefer the selected artwork over the corresponding current or `_old` image. Do not automatically adopt a newer timestamp as artistic approval. Never substitute M for F or vice versa.
- Rich saved the new approved M/F square images at 1K. Inspect dimensions, file signatures, aspect ratio and hashes. Look for approved new versions **in the same folder at the exact resource asset size and aspect ratio required by each existing consuming component** before deriving anything.
- If the correct selected resource-sized version already exists, use it directly (encode to the expected file format only if needed). If not, derive the smaller display resource locally from the selected master, maintaining its approved framing and aspect ratio. Do not enlarge, stretch, or crop off a subject to fill a different aspect ratio. If an actual new composition is required, retain the existing variant and report the exception; do not generate it.
- Leave the artwork library and all historical files intact. Write the active copies into the repository's verified current asset locations; retain previous assets/versions according to existing archive policy. Update the existing registry/manifest and resolver rather than creating a competing asset system. If flat public/artwork paths are not actually active, follow the live resolver and current mapping; do not assume earlier refactoring was deployed.
- For effects without a selection, leave current assets unchanged. Flag invalid images, conflicts, missing pairs and ambiguous IDs individually; proceed with unambiguous replacements.

### 2. Make the website consistently use the approved artwork

Audit references for each changed effect/variant across Portraits discovery and silos, Worlds, homepage/foyer, Gift Wizard, wallpapers, Collection Rewards, and any other consumer of that artwork. Update the assets or bindings actually used. Preserve each consumer's established dimensions and format, and existing layouts. Do not replace unrelated artwork, change Groups or Pets, redesign components, alter payment or print behavior, or reorganize the entire site.

### 3. Put the reviewed prompts into the live generation source

Use the companion JSON as the review transcription, checking historical ID mapping against the actual active prompt builder and model registry. Preserve each approved body; no editorial rewrites, generic material/environment add-ons, new palette clauses or old contradictory text. The December 19–20 final decisions supersede the earlier December 14 approvals where they conflict.

- Folded Book has explicit body and avoid; preserve both. A null avoid field is not an instruction to delete all existing safety/avoid logic or reinstate an older artistic constraint; compare the actual runtime assembly and flag conflicts.
- Preserve current eligibility, identity safeguards, age gate and mandatory clothing coverage. No nudity, no clothing removal, no reduced coverage. Keep clothing visible even when transformed into celestial or sculptural material.
- Check actual NB2.1 and NB3 provider routes/versions; do not infer an endpoint from the model nickname. Both Stained Glass variants, Coral, Sheet Music and Starfield use NB2.1 in the review. Elizabethan uses NB3 for both.
- Bronze and Designer Vinyl model assignments remain unconfirmed for the final test. Keep existing route until resolved; image import can proceed. Plushy final body merges the approved facial paragraph with the retained clothing sentence. Verify this against saved test prompt if available. The approved Bronze test used a shorter historical body than the inventory. Do not automatically restore omitted sentences.
- Keep the manifest's recovered body separate from assembled runtime instructions. Check actual Replicate saved submissions if available; no representation that a transcription is a verified byte-for-byte runtime prompt. If a material discrepancy arises, preserve the currently approved behavior and ask Rich about that specific row.
- 1K and 1:1 are the validation-preview parameters only. Runtime production sizes and aspect ratios must remain product-selected. No "highest possible resolution," 8K or pixel-depth directives in prompt text.

### 4. Mini Figure and source-only changes

Mini Figure (`mini_figure`) is a new independent Portraits effect in Toys: more naturally proportioned figure in an upscale adult vinyl/rubber environment. Keep Designer Vinyl's compact art toy as its own effect, not an alias. Use the existing approved `mini_figure_M_selected` and `mini_figure_F_selected` files. Integrate the new ID into the existing effect catalog, routing, validation and preview registry; test it in staging without enabling any unrelated features.

Clockwork M/F, Persian Court M/F and Reclaimed Bronze M are source changes only; preserve the existing artistic prompts and routes. Rich's selections take precedence. Inventory any remaining appearances of the overused bald/bearded source separately. Do not make new paid predictions to address these items.

### 5. Finish and verify

No Replicate generations, purchases, migrations or production deployment are authorized by this handoff. Do the asset import, prompt changes and local/staging verification now. Do not stop at producing another plan. Keep changes narrowly scoped and reversible.

Return a single concise completion report with:
- selected filenames and their actual destination/resource dimensions; reused size-specific files versus locally derived assets;
- old/current versus replacement hashes, missing or conflicting selections, and unchanged assets;
- changed effect IDs, prompt body/avoid diffs, actual route/model verification and unresolved rows;
- a before/after contact sheet or local screenshots of the changed previews; verify every changed asset loads from the actual consuming routes, and test the new effect's registry/prompt assembly without paid calls;
- tests/build result, branch and commit, and confirmation that nothing has been deployed.

No need to ask for approval again for unambiguous selected image imports. Ask only about concrete exceptions.
