/** Pinned TinyASR asset manifest. Every download is verified against these sizes and hashes before use. */

/** One downloadable or shipped asset. */
export interface AssetEntry {
  /** File name without the gzip suffix. */
  readonly name: string
  /** Path relative to the TinyASR model root, or the package root for the WASM. */
  readonly path: string
  /** Compressed download size in bytes. */
  readonly bytes: number
  /** SHA-256 of the compressed download. */
  readonly sha256: string
  /** Gunzipped size in bytes. */
  readonly uncompressedBytes: number
}

/** Pinned TinyASR source commit. */
export const TINYASR_COMMIT = 'c2e03f26442ab2e4b9e14c3919a85eede2f86d84'
/** TinyASR C API version read by the shipped WASM build. */
export const TINYASR_VERSION = 10
/** Default model download origin. */
export const MODEL_ORIGIN = 'https://huggingface.co'
/** Hugging Face repository that holds the model packs. */
export const MODEL_REPOSITORY = 'TelegramMessenger/TinyASR'
/** Model download path prefix inside the repository. */
export const MODEL_PATH_PREFIX = 'models'

// Generated from TinyASR commit c2e03f26442ab2e4b9e14c3919a85eede2f86d84.
export const PACK_ASSETS = {
  'am': { name: 'am.tzf', path: 'models/am.tzf.gz', bytes: 36730123, sha256: '51a75b6df8bdc1b1d220015c5a9849499dfe63b8e1c59b7e9d4fa5777f6bb827', uncompressedBytes: 41182851 },
  'ar': { name: 'ar.tzf', path: 'models/ar.tzf.gz', bytes: 31288207, sha256: '5fe1ead077de58c3ad899b9ca8f25bf64797872ca8f8a380d41a8ed927e8cbb4', uncompressedBytes: 47732701 },
  'be': { name: 'be.tzf', path: 'models/be.tzf.gz', bytes: 36771925, sha256: '550c75a2e67f7d9a8f9a294a30d174ea3d4e6823035ce7905581f034c406f744', uncompressedBytes: 41182431 },
  'bg-sr-hr-bs-sl-mk': { name: 'bg-sr-hr-bs-sl-mk.tzf', path: 'models/bg-sr-hr-bs-sl-mk.tzf.gz', bytes: 36792926, sha256: '633afa5ce0d5f8395bf340c40d74135e8c688e9039d7a29b2f3793ceb1fe55a9', uncompressedBytes: 41178617 },
  'bn': { name: 'bn.tzf', path: 'models/bn.tzf.gz', bytes: 35834382, sha256: 'acf676cdf33b97072f83224a5af7af105f1a4d86d7e448b6a4afc5d387cba791', uncompressedBytes: 40115488 },
  'el': { name: 'el.tzf', path: 'models/el.tzf.gz', bytes: 35845004, sha256: 'd3f8672c1908d2bcc34c92ee33b32ea89deea0c0e94559b923d5b4a7f3cc2361', uncompressedBytes: 40113843 },
  'en-es-it-pt': { name: 'en-es-it-pt.tzf', path: 'models/en-es-it-pt.tzf.gz', bytes: 32201841, sha256: '7f2dcfcf16abd076769291aff538afa48ae08697c1ec69b90c7b9896f28b2e20', uncompressedBytes: 36923569 },
  'en-km': { name: 'en-km.tzf', path: 'models/en-km.tzf.gz', bytes: 30127841, sha256: '3c967ecf85208ef859f8610084df306b844f01a82f072aeda1413f960774d590', uncompressedBytes: 34618350 },
  'en-ru-uk': { name: 'en-ru-uk.tzf', path: 'models/en-ru-uk.tzf.gz', bytes: 33400935, sha256: '5215d4e6c90b9c119f1267862d83833ba5b6ea9c28c5df4ebefe4265e26f2f53', uncompressedBytes: 38257705 },
  'fa': { name: 'fa.tzf', path: 'models/fa.tzf.gz', bytes: 35815700, sha256: 'aaec798b1752cac92070a21f76ade1eb5773d118990345006f92891978a81514', uncompressedBytes: 40114515 },
  'fr-de': { name: 'fr-de.tzf', path: 'models/fr-de.tzf.gz', bytes: 32274593, sha256: 'bad824503ae2250abab9004e36e863746e540209e01200a2294314e185a6b226', uncompressedBytes: 37013290 },
  'gu-bn-pa-si-or-as': { name: 'gu-bn-pa-si-or-as.tzf', path: 'models/gu-bn-pa-si-or-as.tzf.gz', bytes: 38290793, sha256: '5199fb8981ed019731d7baa1b078043607814b9c10ee76f0ef741a4583d9c83d', uncompressedBytes: 42788832 },
  'he': { name: 'he.tzf', path: 'models/he.tzf.gz', bytes: 37799563, sha256: 'dcda824d137c690816796803af6dfccaab82beb3a1d9387e446803b12aa2d365', uncompressedBytes: 42249722 },
  'hi-mr-ur': { name: 'hi-mr-ur.tzf', path: 'models/hi-mr-ur.tzf.gz', bytes: 31845599, sha256: '5f537351717b1770462a9d5b5c073e02a8f861b7610afcf517f7b7127cff3840', uncompressedBytes: 42916681 },
  'hu-fi-et': { name: 'hu-fi-et.tzf', path: 'models/hu-fi-et.tzf.gz', bytes: 37774766, sha256: '1a9748a89206e1dd0d34111d36e9c26e6ce81118da9258287601adcaaebca353', uncompressedBytes: 42240304 },
  'id-ms': { name: 'id-ms.tzf', path: 'models/id-ms.tzf.gz', bytes: 31307751, sha256: '6182c427226c7ac59e92690fb86cde8414eba8ecb41af1d048bfb19d0e552756', uncompressedBytes: 37020915 },
  'ja': { name: 'ja.tzf', path: 'models/ja.tzf.gz', bytes: 38764152, sha256: 'a45ae9ceefd835f445129186d305162ee40a2c7603b2c8bd762e4a51cbb303d7', uncompressedBytes: 43302166 },
  'ka-hy': { name: 'ka-hy.tzf', path: 'models/ka-hy.tzf.gz', bytes: 36813389, sha256: '28977ea8f4dae34968e1bc8f717dc8c34773fdbad97e5991c4fa369e22e5d73b', uncompressedBytes: 41183471 },
  'kk-ky': { name: 'kk-ky.tzf', path: 'models/kk-ky.tzf.gz', bytes: 37766871, sha256: '8cebf29c2f128fbbeed46a93681f47303dc80d0418a723671ba56fe2c2da1f06', uncompressedBytes: 42249763 },
  'ko': { name: 'ko.tzf', path: 'models/ko.tzf.gz', bytes: 37771646, sha256: '90628502ceb88b0d06f7d47a0d01f2a2c5be7ff5df940050c8a58837396a24f0', uncompressedBytes: 42241406 },
  'ku': { name: 'ku.tzf', path: 'models/ku.tzf.gz', bytes: 36787172, sha256: '9036cad19914bbdef6e57e75632c397bfea8a38fa2c247ac07098deb73e4b04a', uncompressedBytes: 41178347 },
  'lt-lv': { name: 'lt-lv.tzf', path: 'models/lt-lv.tzf.gz', bytes: 36807639, sha256: '908d833e27a77289c20ff114b9567e45836d33eb7b79af037df649906b7d6991', uncompressedBytes: 41175992 },
  'mn': { name: 'mn.tzf', path: 'models/mn.tzf.gz', bytes: 36715471, sha256: '4ad0c074a4996f2e7de27a96504b5967fb53dc218b1c701c7c7b34d87f50f295', uncompressedBytes: 41184009 },
  'my': { name: 'my.tzf', path: 'models/my.tzf.gz', bytes: 35838550, sha256: 'd0deec7b8c745e5f66424c3b98e745d300b0c5f881372a040216dfcbdffda7ce', uncompressedBytes: 40117529 },
  'nl-sv-no-da-is-af': { name: 'nl-sv-no-da-is-af.tzf', path: 'models/nl-sv-no-da-is-af.tzf.gz', bytes: 38278216, sha256: 'f3953e13b986071c11fc333ae6d9ca973fc0a67e9364fb5203e4ac7082e8d234', uncompressedBytes: 42774575 },
  'pl-cs-sk': { name: 'pl-cs-sk.tzf', path: 'models/pl-cs-sk.tzf.gz', bytes: 31813790, sha256: '571550b959e5214de3d8426db75cf108eda63bb532795200c32f0838fbb91849', uncompressedBytes: 39697123 },
  'ro-sq': { name: 'ro-sq.tzf', path: 'models/ro-sq.tzf.gz', bytes: 36809390, sha256: '3ded1e7a2330cf38ebabbf1521d90f91ab6f3c32fbf01be009910fc190546d91', uncompressedBytes: 41175750 },
  'ta-te-kn-ml': { name: 'ta-te-kn-ml.tzf', path: 'models/ta-te-kn-ml.tzf.gz', bytes: 38749394, sha256: '650a602c38c3472f0edc7aed79419fa059dc1b8887dc2e49e2333503add04853', uncompressedBytes: 43324246 },
  'tg': { name: 'tg.tzf', path: 'models/tg.tzf.gz', bytes: 36742404, sha256: '33eaf337b15c98673606e8865be06aa5847c329aed16fd623ac80cdf46592785', uncompressedBytes: 41182427 },
  'th-lo': { name: 'th-lo.tzf', path: 'models/th-lo.tzf.gz', bytes: 36804890, sha256: 'eb8454822468b5d6b84846cd51ad92b1714278d435cefb818f8b43de68916e5c', uncompressedBytes: 41183271 },
  'tk': { name: 'tk.tzf', path: 'models/tk.tzf.gz', bytes: 36778359, sha256: '17c8a03f92f6a80f3d20536fea81b685b8fe801f7b2226c767cf0f27fb27c967', uncompressedBytes: 41178490 },
  'tr-az': { name: 'tr-az.tzf', path: 'models/tr-az.tzf.gz', bytes: 31313514, sha256: '84120b4649fa4d0d44888ef149d03cac9e4cdfd895d3dd17739f07cc63c85f67', uncompressedBytes: 37020527 },
  'tt-ba': { name: 'tt-ba.tzf', path: 'models/tt-ba.tzf.gz', bytes: 37754690, sha256: 'ef115fb5378a2dfed47504c39383fb64a57561fdc417044e1732a2959b7feb7c', uncompressedBytes: 42248672 },
  'uz': { name: 'uz.tzf', path: 'models/uz.tzf.gz', bytes: 34192850, sha256: '525696fb30a35ca5adb5615faec55553f451b9c2aa5401b33fa15bec2ae833b6', uncompressedBytes: 39151265 },
  'vi': { name: 'vi.tzf', path: 'models/vi.tzf.gz', bytes: 36794081, sha256: '3181dd5e2382c447fb09e204b90dd43f5cf93d44dab32ee20bb2b162cee139bb', uncompressedBytes: 41179177 },
  'yue': { name: 'yue.tzf', path: 'models/yue.tzf.gz', bytes: 39728127, sha256: '8e7cce5aed5c546930259bb7f0eb5073b72194c2a403775b5b30e00c32fec29e', uncompressedBytes: 44359429 },
  'zh': { name: 'zh.tzf', path: 'models/zh.tzf.gz', bytes: 37248441, sha256: '5c381dab6ed388ac485c957835e3fe0d67edaebf00c98163b0666dabab478eea', uncompressedBytes: 49852403 },
} as const

export const SHARED_ASSETS = [
  { name: 'silero_vad.onnx', path: 'models/silero_vad.onnx.gz', bytes: 1936861, sha256: '4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13', uncompressedBytes: 2204103 },
  { name: 'tinylid.bin', path: 'models/tinylid.bin.gz', bytes: 3877996, sha256: '40237963d6012b31ac8a62a3efe887f0a1a1a07ed6dd99bf0b3e48b739029876', uncompressedBytes: 4443098 },
  { name: 'tinypar.tpar', path: 'models/tinypar.tpar.gz', bytes: 714826, sha256: 'cc84c450dd4e4fd84932e09f1e4154cced22ce2026a2e949d26ceeca072a4d50', uncompressedBytes: 809036 },
] as const

export const WASM_ASSET = { name: 'tinyasr.wasm', path: 'runtime/tinyasr.wasm', bytes: 885977, sha256: 'feaf674f85b66ff80243397f3c10f103d5eef92ffae277490601ea45af2eb0e7', uncompressedBytes: 885977 } as const

/** One pack key accepted by {@link PACK_ASSETS}. */
export type PackName = keyof typeof PACK_ASSETS
/** One shared asset name. */
export type SharedAssetName = typeof SHARED_ASSETS[number]['name']

/** Build one download URL for an asset at the given origin. */
export function assetUrl(origin: string, asset: AssetEntry): string {
  const base = origin.replace(/\/+$/, '')
  return `${base}/${MODEL_REPOSITORY}/resolve/main/${asset.path}`
}

/** Every asset the Host may download, including the shared models and every pack. */
export const DOWNLOAD_ASSETS: readonly AssetEntry[] = [...SHARED_ASSETS, ...Object.values(PACK_ASSETS)]
