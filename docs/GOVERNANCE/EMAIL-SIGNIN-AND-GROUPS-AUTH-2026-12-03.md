# Email sign-in return, and sign-in before Groups analysis (3 December 2026)

## Email sign-in
The app asks Supabase to return both Google and email sign-ins to `<current site>/auth/callback?next=<current page>`.
Google honours it. Whether the emailed link honours it depends on the shared Supabase email template, which has not been read.
`app/auth/confirm/route.ts` documents a template built on `{{ .SiteURL }}`; with that template every emailed link opens litenco.com and drops the return page. No application change on the preview can alter it.

To check (Supabase dashboard, Authentication, Email Templates): "Magic Link" and "Confirm signup".
- If the link is `{{ .ConfirmationURL }}`, nothing needs changing.
- If it is `{{ .SiteURL }}/auth/confirm?...`, this keeps Production as it is and honours preview addresses (replace the link address only):

      {{ if ge (len .RedirectTo) 18 }}{{ if eq (slice .RedirectTo 0 18) "https://miniramas-" }}{{ .ConfirmationURL }}{{ else }}{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=%2F{{ end }}{{ else }}{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=%2F{{ end }}

  Not tested against Supabase. A template error would stop all sign-in email, so save, send one test link from the preview and one from litenco.com, and restore the old text if either fails. Keep the existing `next` value if it differs.
- A `{{ .ConfirmationURL }}` link must be opened in the same browser that asked for it.

## Why Groups asks for sign-in before analysis
`/api/v1/{portraits,pets,groups}/analyze` all require sign-in (closed as an open vision-model tap).
Portraits and Pets have a second, anonymous route for guests (`/api/v1/foyer/intake`, `/api/v1/pets/foyer/intake`): rationed to 20 per IP per 24 hours, returning a signed note tied to the exact photograph; Portraits also refuses under-18 photographs there.
(On Preview deployments the per-IP ration is skipped by `foyer-preview-bypass.ts`.)
Groups has no guest route, so its page can only call the signed-in one.

To move sign-in to purchase without removing safeguards, Groups needs its own guest intake: the same ration and signed note, and the same `groupsAgeDecision` the signed-in analysis applies (including treating unread faces as unknown), with sign-in still required for generation and payment.
Cost: each guest upload becomes a paid vision call. Not built; awaiting approval.
