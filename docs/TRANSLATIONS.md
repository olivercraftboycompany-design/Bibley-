# Bible translations in Bibley: licences and what the app may do with each

Reviewed for Bibley 10.10.4 (December 12, 2026). Each row links to the rights holder's or distributor's own terms.
This is a good-faith review, **not legal advice**. When a publisher's terms change, update this table and the code
(`index.html`: `VERSION_GROUPS`, `JSON_BIBLES`, `HAO_LIC`, `REMOVED_VERSIONS`; `sw.js`: `TEXT_HOSTS`).

Columns:
- **Display**: may Bibley show the text to readers?
- **Offline cache**: may Bibley keep the text on the device (IndexedDB whole-Bible files, or the service worker's
  `bibley-chapters-v1` chapter cache)?
- **AI**: may the text be sent to an AI model as context?

## 1. Bundled whole-Bible files (`bibles/*.json.gz`, saved whole for offline)

All 15 files come from the Free Use Bible API complete JSON (bible.helloao.org), built from eBible.org (see `bibles/CREDITS.txt`).
11 are public domain and 4 are CC BY-SA 4.0. **They are not "all public domain"**: the CC BY-SA ones need attribution and
share-alike, which the app gives in each chapter header (`sourceLabel`) and in `THIRD-PARTY-NOTICES.md`.

| Id | Translation | Licence | Source / terms | Display | Offline cache | AI |
|---|---|---|---|---|---|---|
| bsb | Berean Standard Bible | Public domain (dedicated 2023) | https://berean.bible/ | Yes | Yes | Yes |
| web | World English Bible (ENGWEBP) | Public domain | https://ebible.org/Scriptures/details.php?id=engwebp | Yes | Yes | Yes |
| msb | Majority Standard Bible | Public domain | https://ebible.org/Scriptures/details.php?id=engmsb | Yes | Yes | Yes |
| kjv | King James Version (KJV2006) | Public domain outside the UK (Crown letters patent in the UK) | https://ebible.org/Scriptures/details.php?id=eng-kjv2006 | Yes | Yes | Yes |
| asv | American Standard Version 1901 | Public domain | https://ebible.org/Scriptures/details.php?id=eng-asv | Yes | Yes | Yes |
| ylt | Young's Literal Translation | Public domain | https://ebible.org/Scriptures/details.php?id=engylt | Yes | Yes | Yes |
| darby | Darby Translation | Public domain | https://ebible.org/Scriptures/details.php?id=engDBY | Yes | Yes | Yes |
| gnv | Geneva Bible 1599 | Public domain | https://ebible.org/Scriptures/details.php?id=enggnv | Yes | Yes | Yes |
| dra | Douay-Rheims 1899 | Public domain | https://ebible.org/Scriptures/details.php?id=engDRA | Yes | Yes | Yes |
| webster | Webster Bible 1833 | Public domain | https://ebible.org/Scriptures/details.php?id=engwebster | Yes | Yes | Yes |
| rv | Revised Version 1885/1895 | Public domain | https://ebible.org/Scriptures/details.php?id=eng-rv | Yes | Yes | Yes |
| fbv | Free Bible Version | CC BY-SA 4.0, © 2018 Dr. Jonathan Gallagher | https://ebible.org/Scriptures/details.php?id=engfbv | Yes, with attribution | Yes | Yes |
| t4t | Translation for Translators | CC BY-SA 4.0, © 2008-2017 Ellis W. Deibler, Jr. | https://ebible.org/Scriptures/details.php?id=eng-t4t | Yes, with attribution | Yes | Yes |
| ulb | Unlocked Literal Bible | CC BY-SA 4.0, © 2017 Door43 World Missions Community | https://ebible.org/Scriptures/details.php?id=engULB | Yes, with attribution | Yes | Yes |
| lsv | Literal Standard Version | CC BY-SA 4.0, © 2020 Covenant Press | https://ebible.org/Scriptures/details.php?id=englsv | Yes, with attribution | Yes | Yes |

CC BY-SA 4.0 conditions (from each eBible.org page): include the copyright and source, mark changes (Bibley changes only
whitespace), and share derived files under the same licence. The bundles are shared under CC BY-SA 4.0 (see `LICENSE` note).

## 2. Live translations (one chapter at a time over the internet)

| Id | Translation | Licence | Served from | Display | Offline cache | AI |
|---|---|---|---|---|---|---|
| esv | English Standard Version | © Crossway. Free **non-commercial** use of the official ESV API with an API key | api.esv.org with **the reader's own key** (terms: https://api.esv.org/) | Yes, with Crossway's notice and a link to esv.org on the page | **No** (SW never caches api.esv.org; session memory capped at 500 verses, `trimEsvMemory`) | **No.** The terms say the ESV text "may not be used, accessed, or processed by any artificial intelligence (AI) system". AI paths send the reference only (`aiMaySeeText`); AI voices and dramatized reading are off for the ESV |
| net | NET Bible | © Biblical Studies Press. Non-commercial quotation "in any form" without written permission; free apps must show "(NET)" linked to netbible.org plus the copyright line | labs.bible.org API (terms: https://netbible.com/copyright, https://labs.bible.org/api_web_service) | Yes, with "(NET)" linked to netbible.org and the notice | **No** (copyrighted; labs.bible.org removed from SW `TEXT_HOSTS`) | Yes (the NET permission has no AI exclusion) |
| bbe | Bible in Basic English | Public domain (open-bibles) | bible-api.com (https://bible-api.com/, https://github.com/seven1m/open-bibles) | Yes | Yes | Yes |
| webbe | World English Bible, British Edition | Public domain | bible-api.com | Yes | Yes | Yes |
| oeb-us, oeb-cw | Open English Bible (partial) | Public domain (open-bibles) | bible-api.com | Yes | Yes | Yes |
| clementine | Clementine Latin Vulgate | Public domain | bible-api.com | Yes | Yes | Yes |
| almeida | Almeida Revista e Corrigida (Lisbon, 1911) | Public domain (1911 text) | bible-api.com id `arc1911` | Yes | Yes | Yes |
| rccv | Romanian Corrected Cornilescu Version | Listed as public domain by open-bibles (not independently verified) | bible-api.com | Yes | Yes | Yes |
| cuv | Chinese Union Version (1919) | Public domain | bible-api.com | Yes | Yes | Yes |
| bkr | Bible kralická | Public domain | bible-api.com | Yes | Yes | Yes |
| cherokee | Cherokee New Testament | Public domain | bible-api.com | Yes | Yes | Yes |
| arbnav | New Arabic Version (Ketab El Hayat) | CC BY-SA 4.0, © 1988, 1997, 2012 Biblica, Inc.; "Biblica®" trademark kept intact | bible.helloao.org (https://ebible.org/Scriptures/details.php?id=arbnav) | Yes, with attribution | Yes | Yes |
| hinirv | Hindi Indian Revised Version | CC BY-SA 4.0, © 2017-2019 Bridge Connectivity Solutions | bible.helloao.org (https://ebible.org/Scriptures/details.php?id=hin2017) | Yes, with attribution | Yes | Yes |
| benirv | Bengali Indian Revised Version | CC BY-SA 4.0, © 2018-2019 Bridge Connectivity Solutions | bible.helloao.org (https://ebible.org/Scriptures/details.php?id=benirv) | Yes, with attribution | Yes | Yes |
| hbomas | Hebrew Masoretic text | Public domain | bible.helloao.org | Yes | Yes | Yes |
| hebmss | Hebrew OT: Open Scriptures Hebrew Bible / WLC | CC BY 4.0 | bundled `b3-heb-*.json` | Yes, with attribution | Yes | Yes |
| grkmss | Greek NT: Robinson-Pierpont Byzantine Textform 2018 | Public domain | bundled `b3-grk-*.json` | Yes | Yes | Yes |

The ESV and NET conditions both require **non-commercial** use. Bibley is free with no ads today; if Bibley ever charges,
sells, shows ads or asks for donations inside the app, both must be re-checked (Crossway defines a site that "accepts
advertising or sponsorships" or "is primarily designed to ... give a donation" as commercial). The ESV API also requires
users and apps to use it "in ways consistent with" Crossway's statement of faith.

## 3. Removed in 10.10.4

These came from **bolls.life**, whose only published copyright position is a one-line disclaimer offering to remove
content on request (https://bolls.life/static/disclaimer.html). bolls.life shows no licence from any of these publishers,
and none of the publishers offers a keyless free licence for apps. They were removed from the version picker, the chapter
loader (`fetchBollsChapter` deleted) and the service worker; chapters an older version cached are purged when 10.10.4
activates. A reader whose saved choice was one of them is moved once, with a notice, to the public-domain Bible shown.

| Id | Translation | Rights holder | Falls back to |
|---|---|---|---|
| nkjv | New King James Version | HarperCollins Christian Publishing (Thomas Nelson) | kjv |
| nlt | New Living Translation | Tyndale House | bsb |
| csb | Christian Standard Bible | Holman Bible Publishers | bsb |
| nasb | New American Standard Bible 1995 | The Lockman Foundation | bsb |
| lsb | Legacy Standard Bible | The Lockman Foundation / Three Sixteen Publishing | bsb |
| mev | Modern English Version | Military Bible Association / Passio | bsb |
| rsv | Revised Standard Version | National Council of Churches | asv |
| ceb | Common English Bible | Common English Bible | bsb |
| amp | Amplified Bible | The Lockman Foundation | bsb |
| msg | The Message | Eugene H. Peterson / NavPress | bsb |
| gnt | Good News Translation | American Bible Society | web |
| erv | Easy-to-Read Version | Bible League International | web |
| nlv | New Life Version | Christian Literature International | web |
| cev | Contemporary English Version | American Bible Society | web |
| cjb | Complete Jewish Bible | David H. Stern / Messianic Jewish Publishers | bsb |
| tlv | Tree of Life Version | Tree of Life Bible Society | bsb |
| nrsv | NRSV Catholic Edition | National Council of Churches | dra |
| isv | International Standard Version | ISV Foundation | bsb |
| nabre | New American Bible, Revised Edition | Confraternity of Christian Doctrine | dra |
| rsvce | RSV Second Catholic Edition | National Council of Churches / Ignatius Press | dra |
| njb | New Jerusalem Bible | Darton, Longman & Todd / Doubleday | dra |
| esv via bolls.life | ESV without a key | Crossway | needs the reader's own ESV API key now |

Also changed: `almeida` now reads bible-api.com's `arc1911` (public domain), because bible-api.com withdrew its old
`almeida` text in November 2026 after it could not verify its licence (https://bible-api.com/).

To bring a removed translation back, it needs a documented licence. Example route, not set up: API.Bible
(https://scripture.api.bible/) offers some copyrighted translations to registered non-commercial apps under per-version
terms. Publisher quotation policies (for example HarperCollins' gratis use of up to 500 verses,
https://www.harpercollinschristian.com/sales-and-rights/permissions/) cover quoting in a work, not serving a whole Bible.

## 4. Rules in the code

- `sw.js` `TEXT_HOSTS` = `bible-api.com`, `bible.helloao.org` (public domain and openly licensed only). `NO_KEEP_HOSTS`
  (`bolls.life`, `labs.bible.org`, `api.esv.org`) are purged from `bibley-chapters-v1` on activate.
- Whole-Bible search download (`noBulkDownload`) is refused for `esv` and `net`.
- `aiMaySeeText(version)` (index.html, also `BibleyCore.aiMaySeeText`, `window.BibleyLicense`) is false for the ESV:
  Study chat (Pro, Cloud, on-device), Scroll Ask, passage study and quiz (they use the WEB instead), Bibley Voice and
  dramatized reading.
- Verses a reader saves on purpose (highlights, notes, memory verses) keep the words they chose. For the ESV this stays
  within Crossway's "up to 500 verses" allowance for normal use; it is the reader's own copy.
