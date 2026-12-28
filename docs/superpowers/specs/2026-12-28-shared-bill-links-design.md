# Shared bill links

**Status:** approved by the owner in conversation, 2026-12-28.

## Why

The group message lists what each person owes, but nobody can see which items
make up their amount without asking the person who split the bill. A link lets
everyone check their own share, with nothing to install.

## What it does

The group message ends with one link:

```
Bill total: ₹6,240 · 10 people
Priya ₹343
Rahul ₹839
…
See what you had: https://<app>/b/<id>
```

- **Opening the link** shows the bill total and everyone's names. Tapping a name
  shows that person's items and amount. The phone remembers the choice for that
  bill.
- **Sharing with one person** (Share and Copy text) includes a link that opens
  straight to their bill.
- **View only.** Nobody can change the bill, and opening a link does not touch a
  bill in progress in the viewer's own app.
- **Fixed copy.** The link shows the bill as it was when shared. Sharing after a
  change makes a new link; sharing an unchanged bill again within a week reuses
  the same one.
- **Kept for 90 days**, then deleted. An expired or wrong link says so plainly.
- **No signal, or saving fails:** the message still sends, without the link.

## Constraints

- Amounts on the shared page must equal what the Share step shows.
- The id must be unguessable: at least 128 random bits.
- Shared bills are untrusted input: validate and cap size on the way in, validate
  again on the way out, and render names as text only.
- Rate-limit creating links, separately from receipt scans.
- Opening the share sheet needs a recent tap, so the link must not make the
  user wait long: a short timeout, then share without it.

## Approaches

1. **One group link, bill stored online — picked.** Short link, short message.
   Uses the Upstash Redis database the app already has for rate limiting. Costs:
   bill contents are stored online for 90 days, and anyone with the link can see
   everyone's items.
2. **One link per person.** Opens directly to each bill, but puts ten links in a
   ten-person message, with no real privacy gain since the whole chat sees them.
3. **Bill packed into the link itself.** Nothing stored, but links run to
   hundreds of characters and can never expire.

## Not included

Live updates to a sent link, editing or payment from the shared page, sign-in,
and deleting a link early.
