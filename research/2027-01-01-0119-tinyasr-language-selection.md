# TinyASR language selection

[Research](__research__.md) · [Plan](../plans/2027-01-01-0119-tinyasr-language-selection.md)

## Evidence

The worker rejects `nb` and `nn` as language codes for the Norwegian pack.
The [TinyASR reference picker](https://github.com/dkaraush/tinyasr/blob/c2e03f26442ab2e4b9e14c3919a85eede2f86d84/web/index.html#L308) uses `no-Bokmål` and `no-Nynorsk`.
The plugin can use those codes internally without changing stored settings.

The first worker check loaded 37 packs. It accepted 72 selections and rejected both Norwegian codes.
The model selected native defaults for Kurdish, Uzbek and Chinese.

## Proof strategy

Exercise both inference paths for every language with 0.5 seconds of synthetic silence. Check the returned model code.
Use local model archives verified against the [release pins](2027-01-01-0111-tinyasr-pack-integrity.md).

## Verification report

### Proven

No formal proof. PDD Kit 0.0.20 cannot translate the module-level language table with LemmaScript.
The plan stays in draft. Two independent reviews and a proof gate are unavailable.

### Tested

The [language tests](../tests/languages.spec.ts) check the Norwegian aliases and preserve the other picker codes.
The built worker loaded all 37 verified packs. Both recognition modes accepted all 74 selections.
Each live stream finished once. Each mode reported the expected language code.
The test used a temporary model cache in memory. The test did not install every model in the user profile.

Separate synthetic speech checks returned final text for Vietnamese, Spanish, French, German, Chinese and both Norwegian variants.
A short Bokmål sample returned text only at the end. Longer samples returned live updates in both Norwegian variants.
The Norwegian output had few matching words. Two additional regional Vietnamese synthetic voices produced empty final results.
The default Vietnamese voice produced live words with diacritics.
These checks used local eSpeak audio in memory.

### Trusted

TinyASR supplies recognition and selects the default variants for Kurdish, Uzbek and Chinese.
The test checks session behavior and language selection. It does not certify word accuracy.

### Not applicable

No physical microphone or authenticated browser session participated in these checks.
