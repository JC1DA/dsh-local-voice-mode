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
/** Release that supplies the compressed assets in this manifest. */
const MODEL_REVISION = '0b8ad96c026b90e3d47e20fa2b3d7b0c87a68239'
/** Preserve the existing download path for custom mirrors. */
const MIRROR_REVISION = 'main'
/** Model download path prefix inside the repository. */
export const MODEL_PATH_PREFIX = 'models'

// Archive sizes and hashes come from the Hugging Face model revision, not the source checkout.
export const PACK_ASSETS = {
  'am': { name: 'am.tzf', path: 'models/am.tzf.gz', bytes: 36730123, sha256: '51a75b6df8bdc1b1d220015c5a9849499dfe63b8e1c59b7e9d4fa5777f6bb827', uncompressedBytes: 41182851 },
  'ar': { name: 'ar.tzf', path: 'models/ar.tzf.gz', bytes: 31288180, sha256: 'ab77dcb6a17fd2b4b0d0ecf1534f6b1147ab28dbabcd6e5a4c4340bdd5eeb4e3', uncompressedBytes: 47732701 },
  'be': { name: 'be.tzf', path: 'models/be.tzf.gz', bytes: 36771925, sha256: '550c75a2e67f7d9a8f9a294a30d174ea3d4e6823035ce7905581f034c406f744', uncompressedBytes: 41182431 },
  'bg-sr-hr-bs-sl-mk': { name: 'bg-sr-hr-bs-sl-mk.tzf', path: 'models/bg-sr-hr-bs-sl-mk.tzf.gz', bytes: 36792910, sha256: '5a0818f88129b4ca15a6e5684901329a056661d9b8b8025d69ac8bb242d9d189', uncompressedBytes: 41178617 },
  'bn': { name: 'bn.tzf', path: 'models/bn.tzf.gz', bytes: 35834382, sha256: 'acf676cdf33b97072f83224a5af7af105f1a4d86d7e448b6a4afc5d387cba791', uncompressedBytes: 40115488 },
  'el': { name: 'el.tzf', path: 'models/el.tzf.gz', bytes: 35845004, sha256: 'd3f8672c1908d2bcc34c92ee33b32ea89deea0c0e94559b923d5b4a7f3cc2361', uncompressedBytes: 40113843 },
  'en-es-it-pt': { name: 'en-es-it-pt.tzf', path: 'models/en-es-it-pt.tzf.gz', bytes: 32201841, sha256: '7f2dcfcf16abd076769291aff538afa48ae08697c1ec69b90c7b9896f28b2e20', uncompressedBytes: 36923569 },
  'en-km': { name: 'en-km.tzf', path: 'models/en-km.tzf.gz', bytes: 30127841, sha256: '3c967ecf85208ef859f8610084df306b844f01a82f072aeda1413f960774d590', uncompressedBytes: 34618350 },
  'en-ru-uk': { name: 'en-ru-uk.tzf', path: 'models/en-ru-uk.tzf.gz', bytes: 33400935, sha256: '5215d4e6c90b9c119f1267862d83833ba5b6ea9c28c5df4ebefe4265e26f2f53', uncompressedBytes: 38257705 },
  'fa': { name: 'fa.tzf', path: 'models/fa.tzf.gz', bytes: 35815690, sha256: '88dce8f9af55e337f325834222808017fe5764a35e5a8ac52375b4779808e71f', uncompressedBytes: 40114515 },
  'fr-de': { name: 'fr-de.tzf', path: 'models/fr-de.tzf.gz', bytes: 32274593, sha256: 'bad824503ae2250abab9004e36e863746e540209e01200a2294314e185a6b226', uncompressedBytes: 37013290 },
  'gu-bn-pa-si-or-as': { name: 'gu-bn-pa-si-or-as.tzf', path: 'models/gu-bn-pa-si-or-as.tzf.gz', bytes: 38290793, sha256: '5199fb8981ed019731d7baa1b078043607814b9c10ee76f0ef741a4583d9c83d', uncompressedBytes: 42788832 },
  'he': { name: 'he.tzf', path: 'models/he.tzf.gz', bytes: 37799563, sha256: 'dcda824d137c690816796803af6dfccaab82beb3a1d9387e446803b12aa2d365', uncompressedBytes: 42249722 },
  'hi-mr-ur': { name: 'hi-mr-ur.tzf', path: 'models/hi-mr-ur.tzf.gz', bytes: 31845582, sha256: 'e3e961db0dfb0fc7508b70015280a1e7aae97d5a458840ca08b7d475e59a94ed', uncompressedBytes: 42916681 },
  'hu-fi-et': { name: 'hu-fi-et.tzf', path: 'models/hu-fi-et.tzf.gz', bytes: 37774766, sha256: '1a9748a89206e1dd0d34111d36e9c26e6ce81118da9258287601adcaaebca353', uncompressedBytes: 42240304 },
  'id-ms': { name: 'id-ms.tzf', path: 'models/id-ms.tzf.gz', bytes: 31307736, sha256: '5f4dc3a9a59b4ffbac3dfcef3cbd487c1859cb3967f38c1400e7a85230ae7eac', uncompressedBytes: 37020915 },
  'ja': { name: 'ja.tzf', path: 'models/ja.tzf.gz', bytes: 38764152, sha256: 'a45ae9ceefd835f445129186d305162ee40a2c7603b2c8bd762e4a51cbb303d7', uncompressedBytes: 43302166 },
  'ka-hy': { name: 'ka-hy.tzf', path: 'models/ka-hy.tzf.gz', bytes: 36813389, sha256: '28977ea8f4dae34968e1bc8f717dc8c34773fdbad97e5991c4fa369e22e5d73b', uncompressedBytes: 41183471 },
  'kk-ky': { name: 'kk-ky.tzf', path: 'models/kk-ky.tzf.gz', bytes: 37766858, sha256: '9af0bc3bb49824d7c5e02a9f81118b19d5d8984af75479a8ab18e8e0ccc7bd12', uncompressedBytes: 42249763 },
  'ko': { name: 'ko.tzf', path: 'models/ko.tzf.gz', bytes: 37771646, sha256: '90628502ceb88b0d06f7d47a0d01f2a2c5be7ff5df940050c8a58837396a24f0', uncompressedBytes: 42241406 },
  'ku': { name: 'ku.tzf', path: 'models/ku.tzf.gz', bytes: 36787158, sha256: '142e1985f19571e75761fecd7d40d27d67f6c21090e4245cdebbb28205b08ae8', uncompressedBytes: 41178347 },
  'lt-lv': { name: 'lt-lv.tzf', path: 'models/lt-lv.tzf.gz', bytes: 36807639, sha256: '908d833e27a77289c20ff114b9567e45836d33eb7b79af037df649906b7d6991', uncompressedBytes: 41175992 },
  'mn': { name: 'mn.tzf', path: 'models/mn.tzf.gz', bytes: 36715471, sha256: '4ad0c074a4996f2e7de27a96504b5967fb53dc218b1c701c7c7b34d87f50f295', uncompressedBytes: 41184009 },
  'my': { name: 'my.tzf', path: 'models/my.tzf.gz', bytes: 35838550, sha256: 'd0deec7b8c745e5f66424c3b98e745d300b0c5f881372a040216dfcbdffda7ce', uncompressedBytes: 40117529 },
  'nl-sv-no-da-is-af': { name: 'nl-sv-no-da-is-af.tzf', path: 'models/nl-sv-no-da-is-af.tzf.gz', bytes: 38278216, sha256: 'f3953e13b986071c11fc333ae6d9ca973fc0a67e9364fb5203e4ac7082e8d234', uncompressedBytes: 42774575 },
  'pl-cs-sk': { name: 'pl-cs-sk.tzf', path: 'models/pl-cs-sk.tzf.gz', bytes: 31813763, sha256: '66ecf9a7b787e9dc77e8b1eb56357e38f309101ea8c531825b34961f8da891fd', uncompressedBytes: 39697123 },
  'ro-sq': { name: 'ro-sq.tzf', path: 'models/ro-sq.tzf.gz', bytes: 36809390, sha256: '3ded1e7a2330cf38ebabbf1521d90f91ab6f3c32fbf01be009910fc190546d91', uncompressedBytes: 41175750 },
  'ta-te-kn-ml': { name: 'ta-te-kn-ml.tzf', path: 'models/ta-te-kn-ml.tzf.gz', bytes: 38749394, sha256: '650a602c38c3472f0edc7aed79419fa059dc1b8887dc2e49e2333503add04853', uncompressedBytes: 43324246 },
  'tg': { name: 'tg.tzf', path: 'models/tg.tzf.gz', bytes: 36742394, sha256: '362f72d70df36b7c7dfeb78b440165d2c3035468dcb39eed0997aa371ebe2f69', uncompressedBytes: 41182427 },
  'th-lo': { name: 'th-lo.tzf', path: 'models/th-lo.tzf.gz', bytes: 36804870, sha256: '0293cfe94a3a344c308365e348570427d6436f7bcc737da961d69eedc4c2b7d8', uncompressedBytes: 41183271 },
  'tk': { name: 'tk.tzf', path: 'models/tk.tzf.gz', bytes: 36778359, sha256: '17c8a03f92f6a80f3d20536fea81b685b8fe801f7b2226c767cf0f27fb27c967', uncompressedBytes: 41178490 },
  'tr-az': { name: 'tr-az.tzf', path: 'models/tr-az.tzf.gz', bytes: 31313496, sha256: '8c24de3262e4615cb0734a32be7ebf9e48eaddf60d9a9bfd4f95d16bb0691a78', uncompressedBytes: 37020527 },
  'tt-ba': { name: 'tt-ba.tzf', path: 'models/tt-ba.tzf.gz', bytes: 37754681, sha256: '3417ec872ce7cd9fff0935534a01d788d05b66d5c3e1b6c84f2b46d020442052', uncompressedBytes: 42248672 },
  'uz': { name: 'uz.tzf', path: 'models/uz.tzf.gz', bytes: 34192838, sha256: '28593eb4d94907077162a508c3953913e25ee1ae7e1c49888812e86e4a955546', uncompressedBytes: 39151265 },
  'vi': { name: 'vi.tzf', path: 'models/vi.tzf.gz', bytes: 36794068, sha256: '57435cb0ccc03aabd571b15fe550dcb5474f7abc75d4e7f541aaa7d5cf6d25fe', uncompressedBytes: 41179177 },
  'yue': { name: 'yue.tzf', path: 'models/yue.tzf.gz', bytes: 39728127, sha256: '8e7cce5aed5c546930259bb7f0eb5073b72194c2a403775b5b30e00c32fec29e', uncompressedBytes: 44359429 },
  'zh': { name: 'zh.tzf', path: 'models/zh.tzf.gz', bytes: 37248428, sha256: '533cd1ccf30fc6f4e0308dfa81f80f0323bacc51a927c1850a24e7a8e176bb59', uncompressedBytes: 49852403 },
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
  const revision = base === MODEL_ORIGIN ? MODEL_REVISION : MIRROR_REVISION
  return `${base}/${MODEL_REPOSITORY}/resolve/${revision}/${asset.path}`
}

/** Every asset the Host may download, including the shared models and every pack. */
export const DOWNLOAD_ASSETS: readonly AssetEntry[] = [...SHARED_ASSETS, ...Object.values(PACK_ASSETS)]
