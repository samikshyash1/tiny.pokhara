"""Generate original street exchanges offline with the local eSpeak NG Nepali synthesizer."""
import ctypes as c
import wave
from pathlib import Path

lines = [
    'नमस्ते, सन्चै हुनुहुन्छ?', 'हजुर, सन्चै छु।',
    'अब कता जाने?', 'तालतिर जाऔँ न।',
    'दाइ, कति भयो?', 'पचास रुपैयाँ भयो।',
    'चिया खान जाऔँ?', 'एकछिन पर्ख है।',
    'तातो चिया, चिया!', 'ताजा फलफूल लिनुस्!',
    'आउनुस्, सेल रोटी छ!', 'ए साथी, यता आऊ!',
]
lib = c.CDLL('libespeak-ng.so.1')
rate = lib.espeak_Initialize(2, 0, None, 0)
samples = bytearray()


@c.CFUNCTYPE(c.c_int, c.POINTER(c.c_short), c.c_int, c.c_void_p)
def receive(data, count, _events):
    if data:
        samples.extend(c.string_at(data, count * 2))
    return 0


lib.espeak_SetSynthCallback(receive)
for index, line in enumerate(lines):
    samples.clear()
    assert lib.espeak_SetVoiceByName([b'ne+m3', b'ne+f3', b'ne+f2', b'ne+m2'][index % 4]) == 0
    lib.espeak_SetParameter(1, 147 + index % 5 * 6, 0)
    text = line.encode()
    assert lib.espeak_Synth(text, len(text)+1, 0, 1, 0, 1, None, None) == 0
    assert len(samples) > rate and any(samples)
    with wave.open(str(Path('public/voices') / f'{index}.wav'), 'wb') as output:
        output.setparams((1, 2, rate, 0, 'NONE', ''))
        output.writeframes(samples)
