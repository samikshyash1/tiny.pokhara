# Street voices

The Nepali lines in this folder were written for Tiny Pokhara and synthesized offline by
`scripts/voices.py`. `index.json` lists every clip with its kind (talk, vendor, conductor,
passenger, rain, greet or player), cue key, exchange group, order within the exchange, voice
persona and text. Cue keys are `kind:cue`, for example `conductor:fare` or `player:greet`.

## Voice model and licence

- Synthesizer: [Piper](https://github.com/OHF-Voice/piper1-gpl), voice
  [`ne_NP-google-medium`](https://huggingface.co/rhasspy/piper-voices/tree/main/ne/ne_NP/google/medium)
  from rhasspy/piper-voices (18 speakers).
- Training data: [OpenSLR 43](https://www.openslr.org/43/), *High quality TTS data for Nepali*,
  recorded by Google and released under
  [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Per the model card, the voice
  was finetuned from Piper's U.S. English `hifi_tts_92` medium model.

The clips are derived from that CC BY-SA 4.0 voice, so this folder (the MP3 clips and
`index.json`) is shared under CC BY-SA 4.0 as well. Attribution: Nepali speech synthesized with
Piper `ne_NP-google-medium`, trained on OpenSLR 43 by Google (CC BY-SA 4.0); lines and voice
processing by Tiny Pokhara.

## Voices

The dataset speakers are all women. Men, grandparents, children and the microbus khalasi are
made by resynthesizing a Piper speaker with WORLD (pyworld): the pitch contour is scaled and the
spectral envelope warped to a longer or shorter vocal tract. Each speaker in an exchange comes
from a different Piper speaker.

## Regenerate

See the docstring of `scripts/voices.py` for the model download and the exact command. Output is
mono 22.05 kHz MP3 at 40 kbps.
