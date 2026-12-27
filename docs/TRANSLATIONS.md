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


<!-- lang-bibles:start (generated from bible-languages.js; see tools/bible-languages-publish.py) -->
## 1b. Bibles in other languages that download when picked (added 2026-12-27, service worker bibley-v154)

One complete Bible for each language the Free Use Bible API (https://bible.helloao.org/api/available_translations.json, 149 languages
with a 66-book Bible on 2026-12-27) offers under a licence that allows redistribution and that Bibley did not already have:
**79 Bibles in 79 languages** (51 CC BY-SA 4.0, 25 public domain, 1 CC BY-NC-SA 4.0, 1 CC BY 4.0, 1 CC BY-NC 4.0). They are built by `tools/bible-languages-build.py --catalog` exactly like section 1 (KJV verse
numbering by alignment, words unchanged; verse bridges the API flattens, such as "6-7", are marked as combined verses) and are **not in
this repository or the app shell**: the files live in the Workers KV namespace `bibley-bibles` and are served read-only by the
`bibley-bibles` Worker (`cloudflare/bibles/`) at `https://bibley-bibles.bibley.workers.dev/<id>.json.gz` (catalog.json, CREDITS.txt and
index.html beside them). The app downloads one when the reader picks it, keeps it in IndexedDB for offline use, and can remove it.

Display: yes, with the licence and copyright line in each chapter header. Offline cache: yes. AI: yes (none of these licences excludes it).
CC BY-SA 4.0 conditions are met as in section 1 (copyright and source shown; Bibley's only changes are verse numbering and spacing;
the converted files are shared under CC BY-SA 4.0). **Non-commercial (NC) licences**: Indonesian AYT (CC BY-NC-SA 4.0) and Wolof MBS
(CC BY-NC 4.0) may only be used non-commercially; Bibley is free with no ads or payments, so this holds today. If Bibley is ever
sold or carries ads, remove `ind_ayt` and `wol_mbs` from `tools/bible-languages.json`.

| Id | Language | Translation | Licence and copyright | Source / terms | File | Notes |
|---|---|---|---|---|---|---|
| ach_abr | Acoli (Acoli) | Acoli Bible Revision | public domain | https://app.library.bible/content/1618808970a5a3ca | 1.2 MB | 10 verse bridges shown as ranges |
| twi_aka | Akan (Akan) | Biblica® Wonhia ɛho kwamma nhoma Akuapem Twi Nkwa Asɛm - Akuapem Twi Bible | CC BY-SA 4.0, Copyright © 1996, 2020 Biblica, Inc. | https://ebible.org/Scriptures/details.php?id=twi | 1.1 MB | 2 verse bridges shown as ranges |
| msy_pbt | Aruamu (Aruamu) | Godɨn Eghaghanim: Akar Gavgavir Dɨkɨrɨzir Ghurim ko Igiam - Aruamu Bible | CC BY-SA 4.0, Copyright © 2020 Pioneer Bible Translators | https://ebible.org/Scriptures/details.php?id=msy2020 | 1.4 MB | 677 verse bridges shown as ranges; 26 KJV verses not in this translation; **3.82% of KJV verse slots empty before bridges were marked** |
| asm_irv | Assamese (অসমীয়া) | ইণ্ডিয়ান ৰিভাইচ ভাৰচন (IRV) আচামিচ - 2019 - Assamese Indian Revised Version Bible | CC BY-SA 4.0, Copyright © 2017, 2018 Bridge Connectivity Solutions | https://ebible.org/Scriptures/details.php?id=asmfb | 1.6 MB | 5 verse bridges shown as ranges; 6 KJV verses not in this translation |
| beo_pio | Beami (Beami) | GODE EA SIA: IDA:IWANE GALA - Bedamuni Bible | CC BY-SA 4.0, Copyright © 2000 Tom Hoey | https://ebible.org/Scriptures/details.php?id=beo | 1.2 MB | 541 verse bridges shown as ranges; 22 KJV verses not in this translation; **4.01% of KJV verse slots empty before bridges were marked** |
| bhd_tlf | Bhadrawahi (Bhadrawahi) | भड्लाई बाइबिल - Bhadrawahi Bible | CC BY-SA 4.0 | https://app.library.bible/content/c2d042a913068a25 | 1.6 MB | 20 verse bridges shown as ranges |
| bis_obb | Bislama (Bislama) | Open Bislama Bible Revised | CC BY-SA 4.0 | https://app.library.bible/content/2aca753d2a653970 | 1.3 MB | 707 verse bridges shown as ranges; 17 KJV verses not in this translation; **3.98% of KJV verse slots empty before bridges were marked** |
| gax_twf | Borana-Arsi-Guji Oromo (Borana-Arsi-Guji Oromo) | Kitaaba Woyyuu - Guji Oromo Bible | CC BY-SA 4.0, Copyright © 2025 The Word for the World International | https://ebible.org/Scriptures/details.php?id=gax | 1.2 MB | 33 verse bridges shown as ranges |
| mya_jvb | Burmese (မြန်မာ) | မြန်မာကျမ်းစာ - Judson Burmese Bible | public domain | https://ebible.org/Scriptures/details.php?id=myajvb | 1.6 MB | 76 verse bridges shown as ranges; 6 KJV verses not in this translation |
| ceb_ulb | Cebuano (Cebuano) | Balaan nga Bibliya - Cebuano Bible | CC BY-SA 4.0, Copyright © 2019 Door43 World Missions Community | https://ebible.org/Scriptures/details.php?id=cebulb | 1.3 MB | 10 verse bridges shown as ranges; 2 KJV verses not in this translation |
| ckb_bib | Central Kurdish (کوردیی ناوەندی) | Biblica® وەشانی بێبەرامبەری کوردیی سۆرانیی ستاندەر - Kurdish Sorani Bible | CC BY-SA 4.0, Copyright © 2020 anonymous | https://ebible.org/Scriptures/details.php?id=ckb | 1.3 MB | - |
| hne_twf | Chhattisgarhi (Chhattisgarhi) | Biblica® सुतंतर समकालीन छत्तीसगढ़ी अनुवाद - Chhattisgarhi Bible | CC BY-SA 4.0, Copyright © 2012, 2016, 2021, 2024 Biblica, Inc. | https://ebible.org/Scriptures/details.php?id=hne | 1.5 MB | - |
| dwr_ent | Dawro (Dawro) | ጌሻ ማጻፋ - Dawro Bible (Ethoipic script) | CC BY-SA 4.0, Copyright © 2011-2024 The Word for the World | https://ebible.org/Scriptures/details.php?id=dwrENT | 1.2 MB | 251 verse bridges shown as ranges; 4 KJV verses not in this translation; **0.93% of KJV verse slots empty before bridges were marked** |
| nld | Dutch (Nederlands) | De Heilige Schrift 1917 - Dutch Bible 1917 | public domain | https://ebible.org/Scriptures/details.php?id=nld | 1.2 MB | - |
| cek_akb | Eastern Khumi Chin (Eastern Khumi Chin) | Asang Khongca Bible (2019) - Asang Khongca Bible | public domain | https://ebible.org/Scriptures/details.php?id=cekak | 1.1 MB | 22 verse bridges shown as ranges |
| epo_bfb | Esperanto (Esperanto) | Londona Biblio - Esperanto Bible | public domain | https://ebible.org/Scriptures/details.php?id=epo | 1.1 MB | - |
| ewe_bib | Ewe (Eʋegbe) | Biblica® Se aɖeke mebla Biblia zazã o Agbenya La™ - Éwé Bible | CC BY-SA 4.0, Copyright © 1988, 2006, 2020 Biblica, Inc. | https://ebible.org/Scriptures/details.php?id=ewe | 1.2 MB | - |
| fin_wp | Finnish (suomi) | Raamattu - Finnish Bible 1933/1938 (Wordproject) | public domain | https://www.wordproject.org/bibles/fi/index.htm | 1.3 MB | 3 verse bridges shown as ranges; 7 KJV verses not in this translation |
| gmv_etw | Gamo (Gamo) | ጌሻ ማጻፋ - Gamo Bible | CC BY-SA 4.0, Copyright © 2024 The Word for the World International | https://ebible.org/Scriptures/details.php?id=gmve | 1.2 MB | 171 verse bridges shown as ranges; **0.64% of KJV verse slots empty before bridges were marked** |
| lug_bib | Ganda (Luganda) | Biblica® Bayibuli Entukuvu, Endagaano Enkadde nʼEndagaano Empya ekwatiddwa ku katambi™ - Luganda Bible | CC BY-SA 4.0, Copyright © 1984, 1986, 1993, 2014 Biblica, Inc. | https://ebible.org/Scriptures/details.php?id=lug | 1.2 MB | - |
| drs_wft | Gedeo (Gedeo) | Woyyichchaa Maxaafa - Gedeo Bible | CC BY-SA 4.0 | https://app.library.bible/content/2b894378475c6aea | 1.4 MB | 6 verse bridges shown as ranges |
| gof_etw | Gofa (Gofa) | ጌሻ ማፃፋ - Gofa: ጌሻ ማፃፋ Bible | CC BY-SA 4.0, Copyright © 2024 The Word for the World International | https://ebible.org/Scriptures/details.php?id=gofe | 1.1 MB | 72 verse bridges shown as ranges; 2 KJV verses not in this translation |
| guj_irv | Gujarati (ગુજરાતી) | ઇન્ડિયન રીવાઇઝ્ડ વર્ઝન ગુજરાતી - 2019 - Gujarati Indian Revised Version Bible | CC BY-SA 4.0, Copyright © 2019 Bridge Connectivity Solutions | https://ebible.org/Scriptures/details.php?id=guj2017 | 1.6 MB | - |
| hat_pds | Haitian Creole (Haitian Creole) | Bib La - Haitian Creole Bible 1985 | public domain | https://ebible.org/Scriptures/details.php?id=hat | 1.2 MB | 7 verse bridges shown as ranges |
| bgc_tlf | Haryanvi (हरियाणवी) | हरियाणवी बाइबिल - Haryanvi Bible | CC BY-SA 4.0 | https://app.library.bible/content/2ef130d3485d3fe4 | 1.6 MB | 34 verse bridges shown as ranges |
| hau_bib | Hausa (Hausa) | Biblica® Buɗaɗɗen Littafi Mai Tsarki, Sabon Rai Don Kowa™ - Hausa Contemporary Bible | CC BY-SA 4.0, Copyright © 2009, 2020 Biblica, Inc. | https://ebible.org/Scriptures/details.php?id=hausa | 1.1 MB | 16 KJV verses not in this translation |
| haw_868 | Hawaiian (ʻŌlelo Hawaiʻi) | Baibala Hemolele - Hawaiian Bible 1868 | public domain | https://ebible.org/Scriptures/details.php?id=haw1868 | 1.1 MB | - |
| heb_mod | Hebrew (עברית) | תנ ך עברי מודרני - Modern Hebrew Bible | public domain | https://ebible.org/Scriptures/details.php?id=heb | 0.9 MB | 10 verse bridges shown as ranges |
| hil_bib | Hiligaynon (Hiligaynon) | Biblica® Libre Ang Pulong Sang Dios - Hiligaynon: Biblica® Libre Ang Pulong Sang Dios (Bible) for the Philippines | CC BY-SA 4.0, Copyright © 1996, 2006, 2011, 2022 Biblica, Inc. | https://ebible.org/Scriptures/details.php?id=hil | 1.2 MB | 455 verse bridges shown as ranges; 3 KJV verses not in this translation; **2.48% of KJV verse slots empty before bridges were marked** |
| hun_wp | Hungarian (magyar) | Károli Biblia - Hungarian Károli Bible (Wordproject) | public domain | https://www.wordproject.org/bibles/hu/index.htm | 1.3 MB | - |
| ibb_bib | Ibibio (Ibibio) | Adisana Ñwed AbasiKe Ikọ Ibibio Ayio Mfịn - Ibibio Contemporary Bible | CC BY-SA 4.0 | https://app.library.bible/content/825826284e6a73a9 | 1.2 MB | - |
| ibo_wp | Igbo (Igbo) | Akwụkwọ Nsọ - Igbo Bible (Wordproject) | public domain | https://www.wordproject.org/bibles/ig/index.htm | 1.2 MB | 3 verse bridges shown as ranges |
| ilo_ulb | Iloko (Iloko) | Ti Biblia - Ilocano Bible | CC BY-SA 4.0, Copyright © 2019 Door43 World Missions Community | https://ebible.org/Scriptures/details.php?id=iloulb | 1.3 MB | 10 verse bridges shown as ranges; 13 KJV verses not in this translation |
| ind_ayt | Indonesian (Indonesia) | Alkitab Yang Terbuka - Indonesian AYT Bible | CC BY-NC-SA 4.0, Copyright © 2011-2024 YLSA-AYT | https://ebible.org/Scriptures/details.php?id=indayt | 1.2 MB | 2 verse bridges shown as ranges; **non-commercial licence** |
| jpn_kou | Japanese (日本語) | 口語訳 - Japanese Kougo-yaku (1955) | public domain | https://github.com/seven1m/open-bibles/blob/3ca49fb73163f42297a32b7b1b1c40cf3dafd84b/jpn-kougo.osis.xml | 1.3 MB | 16 verse bridges shown as ranges |
| kbq_wbt | Kamano (Kamano) | Anumzamofo Ruotage Avontafere - Kamano-Kafe Bible | CC BY-SA 4.0, Copyright © 2022 Tyndale Bible Translators | https://ebible.org/Scriptures/details.php?id=kbq | 1.4 MB | 5 verse bridges shown as ranges; 5 KJV verses not in this translation |
| kan_irv | Kannada (ಕನ್ನಡ) | ಇಂಡಿಯನ್ ರಿವೈಜ್ಡ್ ವರ್ಸನ್ (IRV) - ಕನ್ನಡ - 2019 - Kannada Indian Revised Version Bible | CC BY-SA 4.0, Copyright © 2017, 2019 Bridge Connectivity Solutions | https://ebible.org/Scriptures/details.php?id=kanirv | 1.6 MB | 66 verse bridges shown as ranges; 3 KJV verses not in this translation |
| kik_bib | Kikuyu (Gikuyu) | Biblica® Kiugo Gĩtheru Kĩa Ngai Kĩhingũre - Kikuyu Bible | CC BY-SA 4.0, Copyright © 2013 Biblica, Inc. | https://ebible.org/Scriptures/details.php?id=kik | 1.3 MB | 1 verse bridges shown as ranges |
| mkw_wbt | Kituba (Congo) (Kituba (Congo)) | Mambu ya Nzambi - Kituba Bible | CC BY-SA 4.0, Copyright © 2025 Wycliffe Bible Translators, Inc. | https://ebible.org/Scriptures/details.php?id=mkw | 1.2 MB | 4 verse bridges shown as ranges |
| kos_pub | Kosraean (Kosraean) | BIBLE MUTAL - Kosraean Bible | public domain | https://ebible.org/Scriptures/details.php?id=kos | 1.1 MB | 10 verse bridges shown as ranges; 1 KJV verses not in this translation; **0.51% of KJV verse slots empty before bridges were marked** |
| kfx_osj | Kullu Pahari (Kullu Pahari) | कुलवी औउटर सिराजी बाइबिल - Kulvi Outer Seraji Bible | CC BY-SA 4.0 | https://app.library.bible/content/4761dfda0fe61278 | 1.7 MB | 516 verse bridges shown as ranges; 10 KJV verses not in this translation; **2.77% of KJV verse slots empty before bridges were marked** |
| lao_bib | Lao (ລາວ) | Biblica® Open ພຣະຄຳພີລາວສະບັບສະໄໝໃໝ່ - Biblica® Open Lao Contemporary Version | CC BY-SA 4.0 | https://app.library.bible/content/eab9312f9f16b3a2 | 1.8 MB | - |
| lin_bib | Lingala (lingála) | Biblica® Salela na bonsomi Mokanda na Bomoi - Lingala Bible | CC BY-SA 4.0, Copyright © 2020 Biblica, Inc. | https://ebible.org/Scriptures/details.php?id=lin | 1.1 MB | 1 verse bridges shown as ranges |
| luo_bib | Luo (Dholuo) | Biblica® Ochiw Thuolo Motingʼo Loko Manyien™ - Dholuo Bible | CC BY-SA 4.0, Copyright © 2020 Biblica, Inc. | https://ebible.org/Scriptures/details.php?id=luo | 1.1 MB | - |
| bfz_tlf | Mahasu Pahari (Mahasu Pahari) | बघल्याणी नवां विधान - Baghlayani New Testament | CC BY-SA 4.0 | https://app.library.bible/content/e051b4f945d52400 | 1.6 MB | 5 verse bridges shown as ranges |
| mal_fbf | Malayalam (മലയാളം) | മലയാളം സത്യവേദപുസ്തകം 1910 - പരിഷ്കരിച്ച പതിപ്പ്, സമകാലിക ലിപിയിൽ - Malayalam 1910  Contemporary Orthography | CC BY-SA 4.0, Copyright © 2015 The Free Bible Foundation | https://ebible.org/Scriptures/details.php?id=mal2015 | 1.5 MB | 3 verse bridges shown as ranges; 1 KJV verses not in this translation |
| mdy_twf | Male (Ethiopia) (Male (Ethiopia)) | ጌኤዦ ማፃኣፖ - Maale Bible (Ethiopic script) | CC BY-SA 4.0, Copyright © 2008 The Word for the World International and The Bible Society of Ethiopia | https://ebible.org/Scriptures/details.php?id=mdyeth | 1.4 MB | 228 verse bridges shown as ranges; 8 KJV verses not in this translation; **1.92% of KJV verse slots empty before bridges were marked** |
| mar_irv | Marathi (मराठी) | इंडियन रीवाइज्ड वर्जन (IRV) - मराठी - Marathi Indian Revised Version Bible | CC BY-SA 4.0, Copyright © 2017, 2019 Bridge Connectivity Solutions | https://ebible.org/Scriptures/details.php?id=mar | 1.7 MB | 14 verse bridges shown as ranges; 3 KJV verses not in this translation |
| hlt_mcs | Matu Chin (Matu Chin) | Baibal Olcim - Matupi Chin Standard Bible w/ Strongs | public domain | https://ebible.org/Scriptures/details.php?id=hlt | 1.1 MB | - |
| nme_nz | Mzieme Naga (Mzieme Naga) | Northern Zeme Bible | CC BY-SA 4.0 | https://app.library.bible/content/067bdfb7336cd686 | 1.2 MB | - |
| npi_ulb | Nepali (नेपाली) | पवित्र बाइबल - Nepali Bible | CC BY-SA 4.0, Copyright © 2019 Door43 World Missions Community | https://ebible.org/Scriptures/details.php?id=npiulb | 1.6 MB | 3 verse bridges shown as ranges; 5 KJV verses not in this translation |
| nde_bib | North Ndebele (isiNdebele) | Biblica® IBhayibhili Elingcwele LesiNdebele Elifinyelelekayo - Ndebele Bible | CC BY-SA 4.0, Copyright © 2003, 2006, 2022 Biblica, Inc. | https://ebible.org/Scriptures/details.php?id=nde | 1.2 MB | - |
| nob_wp | Norwegian Bokmål (norsk bokmål) | Bibelen 1930 - Norwegian Bokmål Bible 1930 (Wordproject) | public domain | https://www.wordproject.org/bibles/no/index.htm | 1.2 MB | - |
| nya_bib | Nyanja (Nyanja) | Biblica® Tsekulani Mawu a Mulungu mu Chichewa Chalero - Chichewa Bible | CC BY-SA 4.0, Copyright © 2016, 2002 Biblica, Inc. | https://ebible.org/Scriptures/details.php?id=nya | 1.2 MB | - |
| nyn_bsu | Nyankole (Runyankore) | Baibuli Erikwera - Runyankore - Rukiga Bible 1964 | public domain | https://app.library.bible/content/9bf4c154bb6029f7 | 1.2 MB | 4 verse bridges shown as ranges |
| ory_irv | Odia (ଓଡ଼ିଆ) | ଇଣ୍ଡିୟାନ ରିୱାଇସ୍ଡ୍ ୱରସନ୍ ଓଡିଆ - Oriya Indian Revised Version Bible | CC BY-SA 4.0, Copyright © 2017, 2019, 2021 Bridge Connectivity Solutions | https://ebible.org/Scriptures/details.php?id=ory | 1.5 MB | - |
| gaz_bib | Oromo (Oromoo) | Kitaaba Qulqulluu, Biblica® Hiikkaa Ammayyaa Banamaa Haaraa, Loqoda Dhiʼaa - New Oromo Contemporary Version | CC BY-SA 4.0, Copyright © 2022 Biblica, Inc. | https://ebible.org/Scriptures/details.php?id=gaz | 1.2 MB | 1 verse bridges shown as ranges |
| pes_pbs | Persian (فارسی) | ترجمه قدیم - Old Persion Version Bible | public domain | https://ebible.org/Scriptures/details.php?id=pesOPV | 1.3 MB | 7 verse bridges shown as ranges; 3 KJV verses not in this translation |
| pol_wp | Polish (polski) | Biblia Gdańska - Polish Gdańsk Bible (Wordproject) | public domain | https://www.wordproject.org/bibles/pl/index.htm | 1.3 MB | - |
| pan_irv | Punjabi (ਪੰਜਾਬੀ) | ਇੰਡਿਅਨ ਰਿਵਾਇਜ਼ਡ ਵਰਜ਼ਨ (IRV) - ਪੰਜਾਬੀ - Punjabi Indian Revised Version Bible | CC BY-SA 4.0, Copyright © 2017, 2019 Bridge Connectivity Solutions | https://ebible.org/Scriptures/details.php?id=pan | 1.5 MB | - |
| run_bib | Rundi (Ikirundi) | Open Kirundi Contemporary Bible | CC BY-SA 4.0 | https://app.library.bible/content/916af8770096015e | 1.2 MB | - |
| srp_dkc | Serbian (српски) | Свето писмо или Библија Превод Даничић-Караџић - Serbian DK Bible (Cyrillic) | public domain | https://ebible.org/Scriptures/details.php?id=srp1868 | 1.3 MB | - |
| shr_buk | Shi (Shi) | BIBLIYA NTAGATIFU OMU MASHI - Mashi Bible | CC BY 4.0, Copyright © 2024 BUKAVU Mashi and other Kivu Languages Bible | https://ebible.org/Scriptures/details.php?id=shr | 1.3 MB | 1 KJV verses not in this translation |
| sna_bib | Shona (chiShona) | Biblica® Bhaibheri Dzvene Rakasununguka MuChiShona Chanhasi 2017 - Shona Bible | CC BY-SA 4.0, Copyright © 2005, 2018 Biblica, Inc. | https://ebible.org/Scriptures/details.php?id=sna | 1.2 MB | - |
| sin_wp | Sinhala (සිංහල) | ශුද්ධ වූ බයිබලය - Sinhala Bible (Wordproject) | public domain | https://www.wordproject.org/bibles/si/index.htm | 1.5 MB | 13 verse bridges shown as ranges |
| swh_bib | Swahili (Kiswahili) | Biblica® Toleo Wazi Neno: Bibilia Takatifu™ - Kiswahili Contemporary Version | CC BY-SA 4.0, Copyright © 1984, 1989, 2009, 2015 Biblica, Inc. | https://ebible.org/Scriptures/details.php?id=swhonen | 1.2 MB | - |
| swe_wp | Swedish (svenska) | Bibeln 1917 - Swedish Bible 1917 (Wordproject) | public domain | https://www.wordproject.org/bibles/se/index.htm | 1.3 MB | 1 KJV verses not in this translation |
| tam_irv | Tamil (தமிழ்) | இண்டியன் ரிவைஸ்டு வெர்ஸன் (IRV) - தமிழ் - Tamil Indian Revised Version Bible | CC BY-SA 4.0, Copyright © 2017, 2019 Bridge Connectivity Solutions | https://ebible.org/Scriptures/details.php?id=tam2017 | 1.6 MB | - |
| tdx_sle | Tandroy-Mahafaly Malagasy (Tandroy-Mahafaly Malagasy) | Saontsin’ Añahare - Tandroy Bible | CC BY-SA 4.0, Copyright © 2023 Steve Lellelid | https://ebible.org/Scriptures/details.php?id=tdx | 1.2 MB | 11 verse bridges shown as ranges; 12 KJV verses not in this translation |
| tel_wp | Telugu (తెలుగు) | పవిత్ర బైబిల్ - Telugu Bible (Wordproject) | public domain | https://www.wordproject.org/bibles/tel/index.htm | 1.6 MB | - |
| tha_com | Thai (ไทย) | พระคริสตธรรมคัมภีร์ ฉบับไทยสามัญแบบเปิด - Open Thai Common Version | CC BY-SA 4.0 | https://app.library.bible/content/a62f327aa0179709 | 1.6 MB | 16 KJV verses not in this translation |
| cth_bcf | Thaiphum Chin (Thaiphum Chin) | Thai Phum Holy Bible - Thai Phum Bible | CC BY-SA 4.0, Copyright © 2020 Batupuei Christian Fellowship (copyright only valid in Myanmar; public domain elsewhere) | https://ebible.org/Scriptures/details.php?id=cth | 1.1 MB | - |
| ton_png | Tongan (lea fakatonga) | KO E TOHI TAPU KĀTOA - Revised West Version | public domain | https://ebible.org/Scriptures/details.php?id=ton | 1.2 MB | - |
| ukr_pan | Ukrainian (українська) | Біблія в пер. П.Куліша та І.Пулюя, 1905 - Ukrainian Bible by P. Kulish | public domain | https://ebible.org/Scriptures/details.php?id=ukr1871 | 1.5 MB | 6 verse bridges shown as ranges |
| urd_oucv | Urdu (اردو) | Biblica® آزادانہ اردو ہم عصر ترجمہ - Urdu: Biblica® آزادانہ اردو ہم عصر ترجمہ (Bible) | CC BY-SA 4.0, Copyright © 1999, 2005, 2022, 2024 Biblica, Inc. | https://ebible.org/Scriptures/details.php?id=urdoucv | 1.6 MB | 4 verse bridges shown as ranges |
| uig_ara | Uyghur (ئۇيغۇرچە) | مۇقېددېس كالام (يەنگى يېزىق) - Uyghur Bible (arabic script) | CC BY-SA 4.0, Copyright © 2010 Mukeddes Kalam - Uyghur Bible Translation Committee | https://ebible.org/Scriptures/details.php?id=uigara | 1.6 MB | 241 verse bridges shown as ranges; 4 KJV verses not in this translation; **0.90% of KJV verse slots empty before bridges were marked** |
| wol_mbs | Wolof (Wolof) | Kàddug Yàlla - Wolof Bible (MBS) | CC BY-NC 4.0, Copyright © 2025 La Mission Baptiste du Sénégal | https://ebible.org/Scriptures/details.php?id=wolmbs | 1.2 MB | 20 verse bridges shown as ranges; 13 KJV verses not in this translation; **non-commercial licence** |
| yal_pbt | Yalunka (Yalunka) | Kisin Kiraan Kitabuna - Yalunka Bible | CC BY-SA 4.0, Copyright © 2012 Pioneer Bible Translators | https://ebible.org/Scriptures/details.php?id=yal | 1.1 MB | 2 KJV verses not in this translation |
| yor_wp | Yoruba (Èdè Yorùbá) | Bibeli Mimọ - Yoruba Bible (Wordproject) | public domain | https://www.wordproject.org/bibles/new/yor/index.htm | 1.1 MB | - |

### Languages on the API that Bibley does not offer, and why (53)

The licences say no derivatives (ND) or are unclear, so Bibley does not convert or host them (the brief: skip ND-restricted or unclear).

| Language | Native name | Code | Why | API ids |
|---|---|---|---|---|
| Amharic | አማርኛ | amh | only no-derivatives (ND) licences | amh_amh |
| Baatonum | Baatonum | bba | only no-derivatives (ND) licences | bba_sim |
| Bashkir | Bashkir | bak | only no-derivatives (ND) licences | bak_ibtc |
| Belarusian | беларуская | bel | only no-derivatives: eBible.org lists the A. Bokun Belarusian Bible as CC BY-ND 4.0 (the API metadata says derivatives allowed) | bel_jfc |
| Boko (Benin) | Boko (Benin) | bqc | only no-derivatives (ND) licences | bqc_sim |
| Buriat | Buriat | bxr | only no-derivatives (ND) licences | bxr_ibtc |
| Carpathian Romani | Carpathian Romani | rmc | only no-derivatives (ND) licences | rmc_the |
| Central Huasteca Nahuatl | Central Huasteca Nahuatl | nch | only no-derivatives (ND) licences | nch_tbl |
| Chuj | Chuj | cac | only no-derivatives (ND) licences | cac_wbt |
| Chuukese | Chuukese | chk | only no-derivatives (ND) licences | chk_bsm |
| Croatian | hrvatski | hrv | only no-derivatives (ND) licences | hrv_hrsdc |
| Dadibi | Dadibi | mps | only no-derivatives (ND) licences | mps_tbl |
| Danish | dansk | dan | licence unclear: Danish 1931/1907, OT © 1931 Det Danske Bibelselskab, distributed under Project Gutenberg small print | dan_det |
| Ditammari | Ditammari | tbz | only no-derivatives (ND) licences | tbz_sim |
| Eastern Huasteca Nahuatl | Eastern Huasteca Nahuatl | nhe | only no-derivatives (ND) licences | nhe_tbl |
| Garifuna | Garifuna | cab | only no-derivatives (ND) licences | cab_sblg |
| Guajajára | Guajajára | gub | only no-derivatives (ND) licences | gub_wbt |
| Hiri Motu | Hiri Motu | hmo | only no-derivatives (ND) licences | hmo_png |
| Huallaga Huánuco Quechua | Huallaga Huánuco Quechua | qub | only no-derivatives (ND) licences | qub_wbt |
| Huichol | Huichol | hch | only no-derivatives (ND) licences | hch_wb2 |
| Huli | Huli | hui | only no-derivatives (ND) licences | hui_png |
| Kapingamarangi | Kapingamarangi | kpg | only no-derivatives (ND) licences | kpg_kpt |
| Kara-Kalpak | Kara-Kalpak | kaa | only no-derivatives (ND) licences | kaa_ibtc, kaa_ibtl |
| Kilivila | Kilivila | kij | only no-derivatives (ND) licences | kij_png |
| Kriol | Kriol | rop | only no-derivatives (ND) licences | rop_wbt |
| Kuanua | Kuanua | ksd | only no-derivatives (ND) licences | ksd_png |
| Lithuanian | lietuvių | lit | not a complete Bible: the only edition has 7,006 verses | lit_tpv |
| Lukpa | Lukpa | dop | not a complete Bible: 23,692 verses, and only an ND licence | dop_sim |
| Mam | Mam | mam | only no-derivatives (ND) licences | mam_ost |
| Mari | Mari | mhr | only no-derivatives (ND) licences | mhr_mmu |
| Mbyá Guaraní | Mbyá Guaraní | gun | only no-derivatives (ND) licences | gun_wbt |
| Motu | Motu | meu | only no-derivatives (ND) licences | meu_png |
| Māori | Māori | mri | only no-derivatives: eBible.org lists Paipera Tapu 2012 as CC BY-ND 4.0 (the API metadata says derivatives allowed) | mri_2012 |
| Ossetic | ирон | oss | only no-derivatives (ND) licences | oss_ibtc |
| Pohnpeian | Pohnpeian | pon | only no-derivatives (ND) licences | pon_ssp, pon_sspon |
| Poqomchi' | Poqomchi' | poh | only no-derivatives (ND) licences | poh_pok |
| Riffian | Riffian | rif | only no-derivatives (ND) licences | rif_ati, rif_lti, rif_tti |
| Roviana | Roviana | rug | only no-derivatives (ND) licences | rug_wbt |
| San Blas Kuna | San Blas Kuna | cuk | only no-derivatives (ND) licences | cuk_nvs |
| Somali | Soomaali | som | only no-derivatives (ND) licences | som_sim |
| South Azerbaijani | South Azerbaijani | azb | only no-derivatives (ND) licences | azb_bsa |
| Sunwar | Sunwar | suz | only no-derivatives (ND) licences | suz_wbt |
| Susu | Susu | sus | only no-derivatives (ND) licences | sus_apb, sus_pbt |
| Tibetan | བོད་སྐད་ | bod | only no-derivatives (ND) licences | bod_ntb |
| Tok Pisin | Tok Pisin | tpi | only no-derivatives (ND) licences | tpi_png, tpi_pngon |
| Toma | Toma | tod | only no-derivatives (ND) licences | tod_pbt |
| Turkish | Türkçe | tur | only no-derivatives (ND) licences | tur_ytc |
| Turkmen | türkmen dili | tuk | only no-derivatives (ND) licences | tuk_ibtc, tuk_ibtl |
| Tuvinian | Tuvinian | tyv | only no-derivatives (ND) licences | tyv_ibtc |
| Uzbek | o‘zbek | uzn | only no-derivatives (ND) licences | uzn_ibtc, uzn_ibtl |
| Western Huasteca Nahuatl | Western Huasteca Nahuatl | nhw | only no-derivatives (ND) licences | nhw_tbl |
| Yapese | Yapese | yap | only no-derivatives (ND) licences | yap_bsm |
| Zotung Chin | Zotung Chin | czt | source broken: the API's complete file has one chapter per book (2,807 verses); CC BY-NC 4.0 | czt_zb |
<!-- lang-bibles:end -->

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
