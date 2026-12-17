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
    'आज हिमाल कस्तो खुलेको छ है?', 'हो नि, कति राम्रो देखिन्छ।',
    'बस आउन अझै कति बेर लाग्छ?', 'अब आउँदै छ होला।',
    'दुई कप चिया दिनुस् न।', 'चिनी कति राखौँ?',
    'भोलि पनि यतै भेटौँ है।', 'हुन्छ, बिहानै आउँछु।',
    'दिदी, यो झोला हेर्न मिल्छ?', 'लिनुस् न, अरू रङ पनि छन्।',
    'फोटो खिचिदिनु हुन्छ?', 'हुन्छ, अलि यता सर्नुस् त।',
    'आज डुङ्गा चढ्ने हो?', 'ल, टिकट लिएर आउँछु।',
    'स्कुल बिदा भइसक्यो?', 'भर्खरै छुट्टी भयो।',
    'तातो मकै लिनुस् है!', 'हल्लनचोक जाने, हल्लनचोक!',
    'आजको ताजा तरकारी!', 'चिया र खाजा तयार छ है!',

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
