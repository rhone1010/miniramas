# Email sign-in return, and Groups guest analysis (3 December 2026)

## Email sign-in

The app asks Supabase to return both Google and email sign-ins to `<current site>/auth/callback?next=<current page>`.
Google honours it. Whether the emailed link honours it depends on the shared Supabase email templates, which have not been read
and have not been changed. `app/auth/confirm/route.ts` documents a template built on `{{ .SiteURL }}`; with that template every
emailed link opens litenco.com and drops the return page, and no application change can alter it.

### Where

https://supabase.com/dashboard/project/dqctwzertbujhsjatfyv/auth/templates

Two templates (this project is shared with Production):

- **Magic link or OTP**: sent to an existing account.
- **Confirm sign up**: sent when the address is new.

### What to look for

The `href` of the sign-in link in each template.

- `{{ .ConfirmationURL }}`: the template is not the cause; nothing to change in it.
- `{{ .SiteURL }}/auth/confirm?...`: this is the cause. Proposed replacement below.

### Proposed correction (needs owner approval)

Replace only the address inside `href="..."`. It leaves Production's link as it is and honours addresses that begin
`https://miniramas-` (the preview deployments):

    {{ if and (ge .RedirectTo "https://miniramas-") (lt .RedirectTo "https://miniramas.") }}{{ .ConfirmationURL }}{{ else }}{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=%2F{{ end }}

The two comparisons match exactly the text that starts with `https://miniramas-` (`.` is the character after `-`).

- If what follows `{{ .SiteURL }}` in the current template differs from the above, keep the current text there.
- Not tested against Supabase. Its documentation confirms Go template conditionals. A template error would stop sign-in email, so
  copy the old text first, save, send one test link from the preview and one from litenco.com, and restore if either fails.
- A `{{ .ConfirmationURL }}` link must be opened in the same browser that asked for it. The preview's links would behave that way;
  Production's keep working from any browser.

## Groups guest analysis (approved and built)

Signed-out visitors' Groups photographs go to `POST /api/v1/groups/foyer/intake`:

- one JPEG, PNG or WebP photograph per request, checked before any paid call;
- the same ration as the Portraits and Pets guest checks (20 per IP per 24 hours, one shared count), claimed before the vision call,
  refusing when it cannot be checked;
- the same examination as the signed-in analysis, including `groupsAgeDecision` (unread faces count as unknown);
- a failed examination accepts nothing.

Sign-in is asked for at purchase. `/api/v1/groups/generate` still requires an account and applies the age rule again.
No signed note is issued: no anonymous step consumes one.

Difference from Portraits and Pets: on Preview deployments their ration is skipped (`foyer-preview-bypass.ts`, marked temporary).
That bypass was not extended to Groups, so the ration applies to Groups on the preview too, and preview uploads count against the
same table Production reads.
