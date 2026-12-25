# Bible translations in Bibley: licences and what the app may do with each

Reviewed for Bibley 10.10.4 (December 12, 2026); section 3 and the ESV row changed in 10.10.10; the ESV and seven more bolls.life English texts added in 10.10.11. Each row links to the rights holder's or distributor's own terms.
This is a good-faith review, **not legal advice**. When a publisher's terms change, update this table and the code
(`index.html`: `VERSION_GROUPS`, `JSON_BIBLES`, `HAO_LIC`, `BOLLS_CODES`; `sw.js`: `TEXT_HOSTS`).

Columns:
- **Display**: may Bibley show the text to readers?
- **Offline cache**: may Bibley keep the text on the device (IndexedDB whole-Bible files, or the service worker's
  `bibley-chapters-v1` chapter cache)?
- **AI**: may the text be sent to an AI model as context?

## 1. Bundled whole-Bible files (`bibles/*.json.gz`, saved whole for offline)

The 15 English files come from the Free Use Bible API complete JSON (bible.helloao.org), built from eBible.org (see `bibles/CREDITS.txt`).
11 are public domain and 4 are CC BY-SA 4.0. On December 24, 2026 (service worker bibley-v145) Bibley adds 15 files in other languages
(built by `tools/bible-languages-build.py`, 14 from bible.helloao.org / eBible.org and the Almeida from CrossWire): 12 public domain,
2 CC BY-SA 4.0 (tglulb, hinirv) and the Almeida (public-domain 1911 text, GPL electronic edition). They are re-numbered to the KJV
verse numbering the rest of Bibley uses (Malachi 4, Joel 3, Psalm numbers and titles, Romans 16:25-27); the words are unchanged. **They are not "all public domain"**: the CC BY-SA ones need attribution and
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
| rvr1909 | Reina-Valera 1909 (Spanish) | Public domain | https://ebible.org/Scriptures/details.php?id=spaRV1909 | Yes | Yes | Yes |
| lsg | Louis Segond 1910 (French) | Public domain | https://ebible.org/Scriptures/details.php?id=fraLSG | Yes | Yes | Yes |
| lut1912 | Lutherbibel 1912 (German) | Public domain | https://ebible.org/Scriptures/details.php?id=deu1912 | Yes | Yes | Yes |
| riveduta | Riveduta 1927 (Italian) | Public domain | https://ebible.org/Scriptures/details.php?id=ita1927 | Yes | Yes | Yes |
| diodati | Diodati, 1885 edition (Italian) | Public domain | https://ebible.org/Scriptures/details.php?id=ita1885 | Yes | Yes | Yes |
| synodal | Russian Synodal Translation 1876 | Public domain | https://ebible.org/Scriptures/details.php?id=russyn | Yes | Yes | Yes |
| cuvs | Chinese Union Version, Simplified script | Public domain (per eBible.org) | https://ebible.org/Scriptures/details.php?id=cmn-cu89s | Yes | Yes | Yes |
| kor1910 | Korean Bible 1910 | Public domain (a few verses are missing in the eBible.org source and show as gaps) | https://ebible.org/Scriptures/details.php?id=kor | Yes | Yes | Yes |
| vandyck | Smith-Van Dyck Arabic Bible 1865 (right-to-left) | Public domain | https://ebible.org/Scriptures/details.php?id=arb-vd | Yes | Yes | Yes |
| tglulb | Tagalog Unlocked Literal Bible | CC BY-SA 4.0, © 2018 Door43 World Missions Community | https://ebible.org/Scriptures/details.php?id=tglulb | Yes, with attribution | Yes | Yes |
| vie1934 | Vietnamese Bible 1925/1934 (Kinh Thánh) | Public domain | https://ebible.org/Scriptures/details.php?id=vie1934 | Yes | Yes | Yes |

CC BY-SA 4.0 conditions (from each eBible.org page): include the copyright and source, mark changes (Bibley changes only
whitespace), and share derived files under the same licence. The bundles are shared under CC BY-SA 4.0 (see `LICENSE` note).

## 2. Live translations (one chapter at a time over the internet)

| Id | Translation | Licence | Served from | Display | Offline cache | AI |
|---|---|---|---|---|---|---|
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

The NET conditions require **non-commercial** use. Bibley is free with no ads today; if Bibley ever charges, sells,
shows ads or asks for donations inside the app, this must be re-checked.

**ESV: key option removed in 10.10.10, ESV back via bolls.life in 10.10.11.** The api.esv.org route (the reader's own API
key, 10.10.4 to 10.10.9) stays removed: no key prompt, the saved key (`bible_esv_api_key_v1`) is not read, nothing is
fetched from api.esv.org or audio.esv.org. Since 10.10.11 the ESV reads keyless from bolls.life like the translations in
section 3 (and as before 10.10.4); the 10.10.10 quiet move of a saved ESV to the KJV is gone. Its words are still never
sent to an AI (`aiMaySeeText`, keyed off the `esv` code whatever the source).

## 3. Read live from bolls.life (removed in 10.10.4, restored in 10.10.10)

Removed in 10.10.4 because **bolls.life** publishes no licence from these publishers, only a one-line disclaimer offering
to remove content on request (https://bolls.life/static/disclaimer.html), and none of the publishers offers a keyless free
licence for apps. **Restored in 10.10.10 at the owner's decision**; that licensing position has not changed. They read one
chapter at a time from bolls.life (`BOLLS_CODES`, `fetchBollsChapter`) with a credit line ("text © its publisher; all
rights reserved. Read online via bolls.life."), are not bulk-downloaded (`noBulkDownload`), and the service worker keeps
the chapters a reader opens (`bolls.life` is in `TEXT_HOSTS` again, up to about 1,500 chapters). The 10.10.4 one-time
move to a public-domain Bible (and its notice) is gone; readers it already moved stay on the Bible it chose until they
pick again.

| Id | Translation | Rights holder | Was moved to in 10.10.4 |
|---|---|---|---|
| nkjv | New King James Version | HarperCollins Christian Publishing (Thomas Nelson) | kjv |
| esv | English Standard Version (10.10.11; AI: **No**, never sent to an AI) | Crossway | (reader's own api.esv.org key 10.10.4-10.10.9; not offered in 10.10.10) |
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
| gntd | Good News Translation (US), 2001 | American Bible Society | (new in 10.10.11) |
| auv | An Understandable Version, 1995 (New Testament only) | its translator (rights holder not verified) | (new in 10.10.11) |
| wpnt | Wilbur Pickering's New Testament | Wilbur N. Pickering | (new in 10.10.11) |
| ts2009 | The Scriptures 2009 | Institute for Scripture Research | (new in 10.10.11) |
| lxxe | Septuagint in English, Brenton 1851 (Old Testament; public domain) | public domain | (new in 10.10.11) |
| spe | Samaritan Pentateuch in English, 2013 (Genesis-Deuteronomy only) | its translator / publisher (not verified) | (new in 10.10.11) |
| lbp | Lamsa Peshitta, 1933 | George M. Lamsa / A. J. Holman (copyright status not verified) | (new in 10.10.11) |

10.10.11: every English text in bolls.life's list (https://bolls.life/static/bolls/app/views/languages.json) is now offered,
either bundled (KJV, WEB, BSB, ASV, YLT, GNV, LSV, Douay-Rheims = `dra`), from its existing source (NET, labs.bible.org) or
from bolls.life, except the NIV family (NIV, NIV2011, NIVUK, TNIV, NIRV): bolls.life marks them "ablated" and every verse is
Biblica's prohibition notice. Partial Bibles keep their book list in `BOLLS_BOOKS` (from https://bolls.life/get-books/<CODE>/):
LXXE 1-39, SPE 1-5, AUV and WPNT 40-66; a missing book shows "Not in this translation" without a request. Their apocrypha
books (LXXE, GNTD, also CEVD / NRSV-CE) are outside the reader's 66 books. AI: like the other bolls.life texts (only the
ESV is withheld from AI, under Crossway's ESV API terms).

Also changed: `almeida` now reads bible-api.com's `arc1911` (public domain), because bible-api.com withdrew its old
`almeida` text in November 2026 after it could not verify its licence (https://bible-api.com/).

A documented licence would put these on a firmer footing. Example route, not set up: API.Bible
(https://scripture.api.bible/) offers some copyrighted translations to registered non-commercial apps under per-version
terms. Publisher quotation policies (for example HarperCollins' gratis use of up to 500 verses,
https://www.harpercollinschristian.com/sales-and-rights/permissions/) cover quoting in a work, not serving a whole Bible.

## 4. Rules in the code

- `sw.js` `TEXT_HOSTS` = `bible-api.com`, `bolls.life`, `bible.helloao.org` (10.10.10: bolls.life back). `NO_KEEP_HOSTS`
  (`labs.bible.org`, `api.esv.org`) are purged from `bibley-chapters-v1` on activate.
- Whole-Bible search download (`noBulkDownload`) is refused for `net`, `esv` and the bolls.life translations.
- `aiMaySeeText(version)` (index.html, also `BibleyCore.aiMaySeeText`, `window.BibleyLicense`) is false for the ESV (keyed off
  the version code, so it holds for the bolls.life ESV, 10.10.11): Study chat (Pro, Cloud, on-device), Scroll Ask, passage
  study and quiz, chapter summary, outline and verse summary (they use the WEB instead), Compare explanation (not offered
  with the ESV), Bibley Voice and dramatized reading.
- Verses a reader saves on purpose (highlights, notes, memory verses) keep the words they chose. For the ESV this stays
  within Crossway's "up to 500 verses" allowance for normal use; it is the reader's own copy.
