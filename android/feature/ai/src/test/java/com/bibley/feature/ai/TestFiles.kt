package com.bibley.feature.ai

/** Small copies of the web's data files (same shapes) for the round 2 tests. */
object TestFiles {
    private val map = mapOf(
        "study-data-index.json" to """{"wd":[[39,43,"kjv-strongs-9.json"]],"xr":[[27,43,"cross-references-4.json"]],"mh":[[39,43,"matthew-henry-5.json"]],"jf":[[39,43,"jamieson-fausset-brown-9.json"]],
            "fv":[[42,42,"fathers-by-verse-7.json"]],"wl":{"g":[[1,"strongs-lexicon-greek-1.json"]],"h":[[1,"strongs-lexicon-hebrew-1.json"]]},"wc":{"g":[[1,"strongs-concordance-greek-1.json"]],"h":[[1,"strongs-concordance-hebrew-1.json"]]},"v":1}""",
        "kjv-strongs-9.json" to """{"42":[[],[],["","","","","","","","","","","","","","","","For {God|2316} so {loved|25} the {world|2889}, that he gave his only begotten Son."]]}""",
        "strongs-lexicon-greek-1.json" to """{"from":"x","e":{"2316":["\u03b8\u03b5\u03cc\u03c2","the\u00f3s","theh'-os","a deity, especially the supreme Divinity;","God, god(-ly, -ward).","of uncertain affinity;"],"25":["\u1f00\u03b3\u03b1\u03c0\u03ac\u03c9","agap\u00e1\u014d","ag-ap-ah'-o","to love (in a social or moral sense)","(be-)love(-ed).","perhaps from agan"]}}""",
        "strongs-lexicon-hebrew-1.json" to """{"from":"x","e":{}}""",
        "strongs-concordance-greek-1.json" to """{"e":{"2316":[2,"plpc8,lh54"],"25":[1,"plpc8"]}}""",
        "strongs-concordance-hebrew-1.json" to """{"e":{}}""",
        "cross-references-4.json" to """{"42":{"3.16":"44.5.8 61.4.9-10 99.1.1"}}""",
        "matthew-henry-5.json" to """{"42":{"3":{"o":[["God's love and the new birth.","1-21"]],"s":[[16,18,"Verses 16-18",["God so loved the world.",["h","The gift"],["Note","he gave his Son."]]]]}}}""",
        "jamieson-fausset-brown-9.json" to """{"42":{}}""",
        "fathers-by-verse-7.json" to """{"42":{"3.16":[["f","confessions",3,1,"For God so loved the world, says the Lord."],["s","I","1","2",3,"On the contrary, it is written (John 3:16)."]]}}""",
        "church-fathers-index.json" to """{"fathers":[{"id":"augustine","n":"Augustine","img":"portrait-augustine.jpg","w":[{"id":"confessions","t":"Confessions"}]}]}""",
        "greek-nt-strongs-1.json" to """{"42":[[],[],["","","","","","","","","","","","","","","","\u039f\u1f55\u03c4\u03c9\u03c2|3779 \u03b3\u1f70\u03c1|1063 \u1f20\u03b3\u03ac\u03c0\u03b7\u03c3\u03b5\u03bd|25 \u1f41|3588 \u03b8\u03b5\u1f78\u03c2|2316"]]}""",
    )
    val files = object : AiFiles { override suspend fun bytes(name: String) = (map[name] ?: throw FileUnavailable(name)).toByteArray() }

    private val kjv = mapOf(
        Triple(42, 3, 16) to "For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.",
        Triple(39, 6, 34) to "Take therefore no thought for the morrow: for the morrow shall take thought for the things of itself.",
        Triple(49, 4, 6) to "Be careful for nothing; but in every thing by prayer and supplication with thanksgiving let your requests be made known unto God.",
    ) + (1..6).associate { Triple(18, 23, it) to "Psalm 23 verse $it." }

    val b3 = object : Bibley3Data {
        override suspend fun verse(b: Int, c: Int, v: Int) = kjv[Triple(b, c, v)]?.let { B3Verse(b, c, v, it) }
        override suspend fun chapter(b: Int, c: Int) = kjv.filterKeys { it.first == b && it.second == c }.map { (k, t) -> B3Verse(k.first, k.second, k.third, t) }.sortedBy { it.v }
        override suspend fun search(word: String) = kjv.filterValues { it.lowercase().contains(word.lowercase()) }.map { (k, t) -> B3Verse(k.first, k.second, k.third, t) }
        private val study = StudyData(JsonFiles(files))
        override suspend fun lex(pre: String, n: Int) = study.lex(pre, n)
        override suspend fun conc(pre: String, n: Int) = study.conc(pre, n)
    }
}

/** The native On-device engine, faked: [ready] models are downloaded; generation streams a fixed answer. */
class FakeOnDevice(var ready: Set<String> = emptySet()) : OnDeviceEngine {
    var lastModel: String? = null
    val downloads = mutableListOf<Pair<String, Boolean>>()
    override fun device() = DeviceProfile(8, 20_000_000_000, true, 4)
    override fun state(id: String) = if (id in ready) EngineModelState("installed", OnDeviceCatalog.byId(id)!!.totalBytes)
        else if (id == "gemma2-2b") EngineModelState("downloading", 600_000_000, 4_200_000) else EngineModelState()
    override fun download(id: String, allowCellular: Boolean): String { downloads += id to allowCellular; return "" }
    override fun pause(id: String) {}
    override fun cancel(id: String) {}
    override fun delete(id: String) { ready = ready - id }
    override fun watch(onChange: () -> Unit): () -> Unit = {}
    override fun generate(requestId: String, id: String, messagesJson: String, optionsJson: String, onEvent: (PhoneEvent) -> Unit) {
        lastModel = id
        onEvent(PhoneEvent.Loading(id)); onEvent(PhoneEvent.Token("Grace is God's gift ")); onEvent(PhoneEvent.Token("(Ephesians 2:8).")); onEvent(PhoneEvent.Done("cpu", 9.0))
    }
    override fun stop() {}
}
