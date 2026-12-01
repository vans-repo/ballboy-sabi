# White club logos (sources for the match cards)

Put one white logo per club here, named by the club's slug, for example
`enyimba.png` or `kano-pillars.png`. Use a transparent PNG, white artwork
only, at least 1000 pixels tall.

Then run `npm run cards:logos` in `web/` and commit the files it writes to
`public/cards/logos/`. A club with no file here falls back to a one-colour copy
of its small colour crest in `public/crests/` (and the colour crest in front).
