# Atlas Plus

A Chrome extension adding workload/median-grade search and sort on top of
the University of Michigan [Atlas](https://atlas.ai.umich.edu) course
catalog. See `extension/README.md` for how it works and how to install it.

## ⚠️ A note on Atlas's Terms of Service

This project was built before checking Atlas's Terms of Service, and it
shouldn't have been. Partway through, I read them (`tos.html` in this repo
is the page itself) and found this is explicitly prohibited:

> "Unless indicated to you separately in writing by U-M, you will not use
> any robot, spider, site search/retrieval application, or other manual or
> automated process to access, retrieve, scrape, or index any portion of
> Software."
>
> "You shall not use the Software... to build similar services, software,
> or websites."
>
> "Any data or content downloaded from the Software by you may be used for
> personal and educational purposes only."

The extension's background service worker does exactly the kind of
automated scraping the first clause names, to build exactly the kind of
tool the second clause prohibits. That's true even used by one person for
personal use, and more clearly true if shared with or run by anyone else.

**As a result:**
- The pieces that actually perform automated requests against Atlas
  (`extension/background.js`, `extension/db.js`) and any data pulled from
  it (raw captures at the repo root, anything under `extension/data/`) are
  excluded from version control via `.gitignore` — see that file for the
  full list. They still exist locally for personal use, but this repo's
  git history won't carry them.
- This project isn't going to be published (Chrome Web Store or otherwise),
  and the scraping components aren't something I'm sharing with anyone
  else, code or data.

If you're reading this because you found this repo and are thinking about
building something similar against Atlas: check the target site's ToS
*before* writing code that talks to it, not after — that's the mistake
this project made.
