# Dictionaries bundled with VC Writer

- `en.aff`, `en.dic`: the English Hunspell dictionary from the `dictionary-en`
  package (wooorm/dictionaries), MIT and BSD; see `LICENSE-dictionary-en`.
  Used for spelling in every right-click menu.
- `thesaurus.txt`: built from Moby Thesaurus II by Grady Ward (Project
  Gutenberg ebook #3202), placed in the public domain by its author. Rebuild
  with `node scripts/build-thesaurus.mjs path/to/mthesaur.txt`.
- `es.aff`, `es.dic`: the Spanish Hunspell dictionary from the `dictionary-es`
  package 4.0.0 (the LibreOffice Spanish dictionary by Santiago Bosio), under
  GPL-3.0, LGPL-3.0 or MPL-1.1 at the user's choice; VC Writer takes it under
  MPL-1.1. See `LICENSE-dictionary-es`. Used for Spanish spelling.
- `thesaurus-es.txt`: OpenThesaurus Tesauro Español (LibreOffice's
  `th_es_v2.dat`, Marcelo Garrone), LGPL-2.1, converted to this program's
  one-line-a-word form; see `LICENSE-thesaurus-es`.
