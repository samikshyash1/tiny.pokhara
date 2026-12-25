"""Synthesize the original Nepali street, shop, cabin and rain lines with Piper's Nepali voice.

Voice model: rhasspy/piper-voices ne/ne_NP/google/medium (18 speakers, trained on OpenSLR 43,
CC BY-SA 4.0; see public/voices/README.md). Download it once, outside the repository:

  mkdir -p ~/.cache/piper && cd ~/.cache/piper
  for f in ne_NP-google-medium.onnx ne_NP-google-medium.onnx.json; do
    curl -LO https://huggingface.co/rhasspy/piper-voices/resolve/main/ne/ne_NP/google/medium/$f; done

Then regenerate public/voices/*.mp3 and public/voices/index.json from the repository root
(NixOS shown; elsewhere `pip install piper-tts pyworld numpy` and have ffmpeg on PATH):

  nix shell --impure --expr 'let p=(builtins.getFlake "nixpkgs").legacyPackages.${builtins.currentSystem};
    in p.buildEnv{name="voices";ignoreCollisions=true;paths=[p.piper-tts p.ffmpeg
    (p.python3.withPackages(q:[q.pyworld q.numpy]))];}' -c python3 scripts/voices.py ~/.cache/piper/ne_NP-google-medium.onnx

Add --keep to render only lines that are not in index.json yet and keep every existing take.

The dataset voices are all women. Men, grandparents, children and the khalasi are made by
resynthesizing a Piper speaker with WORLD (pyworld): the pitch contour is scaled and the
spectral envelope is warped to a longer or shorter vocal tract, so intonation stays natural.
Piper samples noise, so reruns give the same lines and voices with slightly different takes.
"""
import json
import subprocess
import sys
import tempfile
import wave
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import pyworld

OUT = Path('public/voices')

# Personas: Piper speaker, pitch ratio, vocal tract warp, length scale. f women, m men,
# g grandmothers, o elderly men, k children, c the microbus khalasi (one recurring voice).
PEOPLE = {
    'f': [(0, 1, 1, 1), (3, 1, 1, .96), (7, 1, 1, 1.05), (10, 1, 1, .94), (14, 1, 1, 1.02), (17, 1, 1, .98),
          (2, 1, 1, 1.04), (4, 1, 1, .97), (11, 1, 1, 1.01), (15, 1, 1, .95), (1, 1, 1, 1.06), (13, 1, 1, .99)],
    'm': [(8, .58, .88, 1.02), (16, .6, .9, .98), (12, .55, .87, 1.04), (6, .62, .89, .96), (0, .57, .86, 1),
          (5, .59, .9, 1.06), (14, .61, .88, .95), (7, .56, .87, 1.03), (1, .6, .89, .99), (15, .57, .88, 1.01)],
    'g': [(12, .9, .96, 1.14), (6, .88, .97, 1.12), (16, .91, .95, 1.16)],
    'o': [(16, .5, .86, 1.15), (8, .52, .85, 1.12)],
    'k': [(2, 1.2, 1.1, .96), (11, 1.24, 1.12, .94), (9, 1.18, 1.09, .97)],
    'c': [(9, .63, .9, .86)],
    # p is the player, a young woman: one voice for every line she says.
    'p': [(5, 1.03, 1.01, .98)],
}

# (kind, speakers per line, lines[, cue]). Each speaker label keeps one voice through its exchange.
GROUPS = [
    ('talk', 'f1 f2 f1', ['नमस्ते दिदी, सन्चै हुनुहुन्छ?', 'सन्चै छु बहिनी, तिमीलाई कस्तो छ?', 'ठिकै छ, अफिस जाँदै थिएँ।']),
    ('talk', 'm1 m2 m1', ['ओ साहुजी, दुई कप दूध चिया है।', 'चिनी कम कि धेरै?', 'एउटामा कम, अर्कोमा अलिकति बढी।']),
    ('talk', 'f1 m1 f1', ['आज खाजामा के खाने त?', 'मोमो खाऔँ न, यो पसलको झोल मोमो एकदम मीठो छ।', 'ल हुन्छ, बफ कि चिकन?']),
    ('talk', 'f1 f2', ['आमाले बिहानै सेल रोटी पकाउनुभएको थियो।', 'ओहो, मलाई पनि एउटा ल्याइदिनु नि।']),
    ('talk', 'm1 f1', ['फेवातालको पानी आज कति सफा देखिएको!', 'हावा नचलेर होला, माछापुच्छ्रे पनि पानीमा देखिन्छ।']),
    ('talk', 'f1 m1 f1', ['दाइ, डुङ्गा एक घण्टाको कति हो?', 'एक घण्टाको सात सय, लाइफ ज्याकेट पनि दिन्छौँ।', 'तालबाराहीसम्म पुर्याइदिनुहुन्छ?']),
    ('talk', 'm1 m2 m1', ['भोलि बिहान सारङकोट जाने हो?', 'हो, सूर्योदय हेर्न चार बजे उठ्नुपर्छ।', 'बाबा, त्यति बिहानै? ल ठिक छ, अलार्म लगाउँछु।']),
    ('talk', 'f1 f2', ['हेर त, माछापुच्छ्रे कस्तो टल्किरहेको!', 'अन्नपूर्ण पनि पूरै खुलेको छ आज।']),
    ('talk', 'f1 m1', ['बेलुका लेकसाइडतिर घुम्न जाऔँ न।', 'जाऔँ, तालको किनारमा बसेर मकै खाऔँला।']),
    ('talk', 'f1 f2', ['महेन्द्रपुलबाट कपडा किनेर ल्याएको?', 'हो, त्यहाँ अलि सस्तो पाइन्छ नि।']),
    ('talk', 'g1 f1', ['शनिबार बिहान विन्ध्यवासिनी मन्दिर जाने है।', 'हुन्छ आमा, पूजाको सामान म किनेर ल्याउँछु।']),
    ('talk', 'm1 f1 m1', ['आज त घाम चर्को लाग्यो है।', 'बेलुका पानी पर्छ जस्तो छ, छाता बोकेको छौ?', 'ओहो, बिर्सिएँ।']),
    ('talk', 'o1 m1', ['पोखरामा पानी परेपछि त रोकिँदै रोकिँदैन।', 'त्यसैले त यहाँ यति हरियाली छ नि बा।']),
    ('talk', 'f1 m1', ['पृथ्वीचोक जाने बस कहाँबाट चढ्ने हो?', 'अगाडिको चोकबाट, माइक्रो पाँच मिनेटमै आउँछ।']),
    ('talk', 'f1 k1 f1', ['नानी, गृहकार्य सकियो?', 'सकियो मामु, अब खेल्न जाऊँ?', 'खाना खाएर मात्र जाने है।']),
    ('talk', 'm1 m2', ['हेलो? हजुर, सुनिएन, फेरि भन्नुस् त।', 'नेटवर्क आएन जस्तो छ, म पछि फोन गर्छु।']),
    ('talk', 'm1 f1 m1', ['दशैँमा घर जाने हो कि यतै बस्ने?', 'घर जान्छु, आमाको हातबाट टीका लगाउनु छ।', 'मलाई पनि घरको मासु र सेल रोटीको याद आयो।']),
    ('talk', 'k1 k2', ['तिहारमा देउसी खेल्न जाने हो?', 'पक्का! यसपालि भैलो पनि गाउने।']),
    ('talk', 'f1 m1 f1', ['दाइ, शान्ति स्तूप जाने बाटो कता हो?', 'डुङ्गाबाट तालपारि गएर उकालो हिँड्नुपर्छ।', 'धन्यवाद है दाइ।']),
    ('talk', 'm1 m2', ['माफ गर्नुहोस्, डेभिस फल्स यहाँबाट कति टाढा छ?', 'धेरै टाढा छैन, ट्याक्सीमा दस मिनेट जति लाग्छ।']),
    ('talk', 'm1 m2 m1', ['ए, तँ त मोटाइस् नि यार!', 'के गर्नु, दिनदिनै मोमो खाएपछि।', 'ल, भोलिदेखि बिहान दौडिन जा।']),
    ('talk', 'm1 m2 m1', ['केटा, फेरि ढिलो आइस्?', 'के गर्ने, बाटोमा जाम थियो नि।', 'सधैँ जाम, सधैँ जाम!']),
    ('talk', 'f1 m1 f1 m1', ['दाइ, यो पस्मिनाको कति हो?', 'दुई हजार पाँच सय।', 'अलि घटाउनुस् न, दुई हजारमा दिनुस्।', 'ल, तपाईंलाई भनेर दुई हजार दुई सय।']),
    ('talk', 'f1 f2 f1', ['गोलभेँडा किलोको कति हो?', 'अस्सी रुपैयाँ, बिहानै आएको ताजा हो।', 'ल, दुई किलो दिनुस्।']),
    ('talk', 'f1 m1', ['छिमेकी दाइ, बत्ती गएको छ कि हाम्रो मात्रै?', 'सबैतिर गएको छ, एकछिनमा आउँछ होला।']),
    ('talk', 'm1 m2', ['तालको माछा कहाँ मीठो पाइन्छ?', 'तालछेउको सानो होटलमा, पोलेको माछा खानैपर्छ।']),
    ('talk', 'k1 f1', ['मामु, आकाशमा कति धेरै प्याराग्लाइडर उडेका!', 'ठूलो भएपछि तिमी पनि सारङकोटबाट उड्नू नि।']),
    ('talk', 'f1 m1 f1', ['भोलि दिदीको बिहे छ, आउनु है।', 'अवश्य आउँछु, के लगाएर आउने?', 'दौरा सुरुवाल र ढाका टोपी लगाएर आऊ।']),
    ('talk', 'f1 f2', ['चिप्लेढुङ्गामा नयाँ जुत्ता पसल खुलेको छ रे।', 'ए हो र? बेलुका हेर्न जाऔँ।']),
    ('talk', 'k1 f1 k1', ['परीक्षाको नतिजा कहिले आउँछ?', 'अर्को हप्ता रे, नडराऊ, राम्रै आउँछ।', 'मलाई त अहिल्यै डर लागिसक्यो।']),
    ('talk', 'm1 m2', ['हिजोको फुटबल खेल हेरिस्?', 'हेरेँ, पोखराले जित्यो नि!']),
    ('talk', 'f1 m1 f1', ['आज बेलुका के पकाउने?', 'दाल, भात, साग र गुन्द्रुकको अचार।', 'वाह, मुख रसायो।']),
    ('talk', 'm1 m2 m1', ['दाइ, कति बज्यो?', 'साढे चार बज्यो।', 'ओहो, ढिलो भइसक्यो।']),
    ('talk', 'f1 g1', ['हजुरआमा, यता बस्नुस् न, घाम ताप्नुस्।', 'बाँचिरहू नातिनी, कति ज्ञानी छ्यौ।']),
    ('talk', 'm1 f1', ['यो कुकुर हरेक दिन यहीँ बस्छ।', 'पसलेले खाना दिन्छन् नि, त्यसैले।']),
    ('talk', 'f1 m1', ['साहुजी, पसल कति बजे खोल्नुहुन्छ?', 'बिहान सात बजेदेखि राति नौ बजेसम्म।']),
    ('talk', 'm1 f1', ['भाइ, यहाँ नजिकै एटीएम छ?', 'त्यो बैंकको छेउमा छ, सिधै जानुस्।']),
    ('talk', 'f1 m1', ['साइकल भाडामा पाइन्छ?', 'पाइन्छ, घण्टाको डेढ सय।']),
    ('talk', 'g1 o1', ['छोरा अझै विदेशबाटै फोन गर्छ?', 'हरेक साँझ गर्छ, अर्को वर्ष घर आउँछु भन्छ।']),
    ('talk', 'f1 f2', ['तीजमा रातो सारी लगाउने कि हरियो?', 'रातो नै राम्रो देखिन्छ, चुरा पनि मिलाउनुपर्छ।']),
    ('talk', 'f1 m1', ['तालबाराहीमा आज धेरै भीड रहेछ।', 'शनिबार हो नि, सबै दर्शन गर्न आएका।']),
    ('talk', 'o1 g1', ['बजार कहिलेदेखि यति महँगो भयो?', 'के गर्नु, सबै चीजको भाउ बढ्यो।']),
    ('talk', 'm1 m2', ['यसपालि जाडो चाँडै आउँछ रे।', 'हो, बिहान बिहान त अहिल्यै चिसो हुन थाल्यो।']),
    ('talk', 'f1 m1 f1', ['यो शनिबार पिकनिक जाने हो?', 'बेगनास तालतिर जाऔँ, त्यहाँ शान्त हुन्छ।', 'हुन्छ, म खाजा बनाएर ल्याउँछु।']),
    ('vendor', 'm1', ['मोमो, तातो तातो मोमो! प्लेटको डेढ सय!']),
    ('vendor', 'm1', ['चटपटे, पिरो चटपटे! आउनुस्, आउनुस्!']),
    ('vendor', 'm1', ['पानीपुरी, पानीपुरी! अमिलो पिरो पानीपुरी!']),
    ('vendor', 'f1', ['पोलेको मकै, तातो मकै!']),
    ('vendor', 'f1', ['ताजा तरकारी! काउली, बन्दा, गोलभेँडा!']),
    ('vendor', 'm1', ['पस्मिना हेर्नुस् न, असली पस्मिना!']),
    ('vendor', 'f1', ['तातो चिया, दूध चिया, कालो चिया!']),
    ('vendor', 'f1', ['सेल रोटी, तातो सेल रोटी!']),
    ('vendor', 'm1', ['सुन्तला, मीठो सुन्तला, सस्तोमा!']),
    ('vendor', 'o1', ['केरा, दर्जनको डेढ सय!']),
    ('vendor', 'm1', ['लस्सी, चिसो चिसो लस्सी!']),
    ('vendor', 'f1', ['आलु चप, पकौडा, तातै छ!']),
    ('vendor', 'f1', ['फलफूल लिनुस्, स्याउ, अम्बा, अनार!']),
    ('vendor', 'm1', ['ढाका टोपी, ढाका टोपी, राम्रो डिजाइन!']),
    ('vendor', 'g1', ['भटमास, भुटेको मकै, लिनुस् न!']),
    ('vendor', 'm1', ['आइसक्रिम, चिसो आइसक्रिम!']),
    ('conductor', 'c1', ['लेकसाइड, हल्लनचोक! आउनुस्, आउनुस्!'], 'board'),
    ('conductor', 'c1', ['सिधै, सिधै!'], 'ride'),
    ('conductor', 'c1', ['ओराली छ?'], 'ride'),
    ('conductor', 'c1', ['ल जाऊँ!'], 'go'),
    ('conductor', 'c1', ['भाडा दिनुस् है।'], 'ride'),
    ('conductor', 'c1', ['पछाडि सर्नुस्, ठाउँ छ।'], 'board'),
    ('conductor', 'c1', ['हल्लनचोक, हल्लनचोक, खाली सिट छ!'], 'board'),
    ('conductor', 'c1', ['बिस्तारै ओर्लिनुस्, बिस्तारै।'], 'exit'),
    ('conductor', 'c1', ['दाइ, ढोकाबाट अलि भित्र आउनुस्।'], 'board'),
    ('conductor', 'c1', ['दाइ, रोक्नुस्, ओराली!'], 'stop'),
    ('conductor', 'c1', ['खुद्रा दिनुस् न, खुद्रा छैन।'], 'ride'),
    ('conductor', 'c1', ['चढ्ने भए छिटो चढ्नुस्!'], 'board'),
    ('passenger', 'f1 c1', ['दाइ, अगाडि रोकिदिनुस् न।', 'हुन्छ, चोकमा रोक्छौँ।']),
    ('passenger', 'm1 c1', ['भाडा कति हो?', 'तीस रुपैयाँ, विद्यार्थीलाई बीस।']),
    ('passenger', 'f1 c1', ['यो गाडी हल्लनचोक जान्छ?', 'जान्छ, चढ्नुस् चढ्नुस्।']),
    ('passenger', 'g1 c1', ['झ्याल अलि खोलिदिनुस् न बाबु, गर्मी भयो।', 'हुन्छ आमा, ल हावा आयो।']),
    ('passenger', 'f1 c1', ['ए भाइ, गीत अलि ठूलो बजाइदेऊ न।', 'ल दिदी, यो गीत त मलाई पनि मन पर्छ।']),
    ('passenger', 'm1 c1', ['कति बेर लाग्छ पुग्न?', 'जाम नभए दस मिनेट।']),
    ('passenger', 'm1 o1', ['हजुर, यहाँ बस्नुस्, म उभिन्छु।', 'धन्यवाद बाबु।']),
    ('passenger', 'f1 f2', ['आज माइक्रो अलि खाली रहेछ है।', 'बिहान भए त खुट्टा राख्ने ठाउँ पनि हुँदैन।']),
    ('rain', 'f1 f2', ['ए, पानी पर्यो!', 'छाता ल्याएको छैन, एकछिन ओत लागौँ।']),
    ('rain', 'm1 m2', ['झरी त ठूलै आयो नि।', 'त्यो पसलको छानामुनि उभिऊँ।']),
    ('rain', 'f1 m1', ['लुगा भिजिसक्यो!', 'दौडिहाल्नुस्, अगाडि पाटी छ।']),
    ('rain', 'm1 f1', ['पोखराको पानी, एकैछिनमा आउँछ, एकैछिनमा जान्छ।', 'हो, अलि पर्खौँ, अहिल्यै रोकिन्छ होला।']),
    ('rain', 'g1 k1', ['नानी, पानीमा नखेल, रुघा लाग्छ।', 'हुन्छ हजुरआमा।']),
    ('rain', 'm1', ['ओहो, कस्तो चट्याङ परेको!']),
    ('rain', 'f1 f2', ['मेरो जुत्ता त पूरै भिज्यो।', 'चिया खाँदै पानी रोकिन पर्खौँ न।']),
    # Lines played on a key press (mixer cue): the khalasi asks for and settles the fare, people
    # answer a namaste, vendors hand over tea or a snack, and the player's own lines.
    ('conductor', 'c1', ['ला भाडा, भाडा दिनुस् है।'], 'fare'),
    ('conductor', 'c1', ['दिदी, भाडा?'], 'fare'),
    ('conductor', 'c1', ['भाडा पाउँ न।'], 'fare'),
    ('conductor', 'c1', ['ल, बीस रुपैयाँ फिर्ता। धन्यवाद है।'], 'change'),
    ('conductor', 'c1', ['ठ्याक्कै भयो, धन्यवाद!'], 'change'),
    ('conductor', 'c1', ['ल, दस रुपैयाँ फिर्ता लिनुस्।'], 'change'),
    ('greet', 'f1', ['नमस्ते बहिनी, सन्चै?']),
    ('greet', 'm1', ['नमस्कार!']),
    ('greet', 'g1', ['नमस्ते नानी, कता हिँड्यौ?']),
    ('greet', 'o1', ['नमस्ते, नमस्ते। राम्रो छ?']),
    ('greet', 'k1', ['नमस्ते दिदी!']),
    ('greet', 'f1', ['ओहो नमस्ते! धेरै दिनपछि भेट भयो।']),
    ('greet', 'm1', ['नमस्ते! घुम्न निस्किनुभएको?']),
    ('vendor', 'f1', ['ल, तातो चिया। बीस रुपैयाँ।'], 'tea'),
    ('vendor', 'm1', ['चिया तयार छ, बीस रुपैयाँ है।'], 'tea'),
    ('vendor', 'm1', ['ल, तातो मोमो! डेढ सय भयो।'], 'snack'),
    ('vendor', 'f1', ['ल लिनुस्, झोल मोमो। डेढ सय।'], 'snack'),
    ('vendor', 'f1', ['मकै लिनुस्, पचास रुपैयाँ।'], 'corn'),
    ('player', 'p1', ['ल दाइ, भाडा।'], 'fare'),
    ('player', 'p1', ['नमस्ते!'], 'greet'),
    ('player', 'p1', ['दाइ, एउटा चिया दिनुस् न।'], 'tea'),
    ('player', 'p1', ['एक प्लेट मोमो दिनुस् न।'], 'snack'),
    ('player', 'p1', ['दिदी, एउटा मकै दिनुस् न।'], 'corn'),
]


def assign():
    """Give each speaker label a persona, rotating through the pool so neighbours differ."""
    turn = {kind: i * 5 for i, kind in enumerate(PEOPLE)}
    jobs = []
    for group, (kind, who, lines, *cue) in enumerate(GROUPS):
        labels = who.split()
        assert len(labels) == len(lines), (group, lines)
        cast = {}
        for label in dict.fromkeys(labels):
            pool = PEOPLE[label[0]]
            while True:
                person = (label[0], turn[label[0]] % len(pool))
                turn[label[0]] += 1
                # Never let two people in one exchange come from the same Piper speaker.
                if label[0] == 'c' or pool[person[1]][0] not in [PEOPLE[c][i][0] for c, i in cast.values()]:
                    break
            cast[label] = person
        assert len({PEOPLE[c][i][0] for c, i in cast.values()}) == len(cast), group
        for order, (label, text) in enumerate(zip(labels, lines)):
            jobs.append({'id': len(jobs), 'kind': kind, 'group': group, 'order': order,
                         'voice': '%s%d' % cast[label], 'text': text, **({'cue': cue[0]} if cue else {})})
    return jobs


def render(job, model):
    speaker, ratio, warp, length = PEOPLE[job['voice'][0]][int(job['voice'][1:])]
    with tempfile.TemporaryDirectory() as tmp:
        raw = Path(tmp) / 'raw.wav'
        subprocess.run(['piper', '-m', model, '-s', str(speaker), '-f', str(raw), '--length-scale', str(length),
                        '--noise-scale', '.6', '--noise-w', '.75', '--sentence-silence', '0'],
                       input=job['text'].encode(), check=True, capture_output=True)
        with wave.open(str(raw)) as w:
            rate = w.getframerate()
            x = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float64) / 32768
        if (ratio, warp) != (1, 1):
            f0, t = pyworld.harvest(x, rate, f0_floor=60, f0_ceil=600)
            sp, ap = pyworld.cheaptrick(x, f0, t, rate), pyworld.d4c(x, f0, t, rate)
            bins = np.arange(sp.shape[1])
            source = np.clip(bins / warp, 0, bins[-1])
            sp = np.array([np.interp(source, bins, row) for row in sp])
            ap = np.array([np.interp(source, bins, row) for row in ap])
            x = pyworld.synthesize(f0 * ratio, sp, ap, rate)
        # Trim to 60 ms either side of speech and level every voice to the same speech RMS.
        loud = np.flatnonzero(np.abs(x) > .02)
        pad = int(.06 * rate)
        x = x[max(0, loud[0] - pad):loud[-1] + pad]
        speech = x[np.abs(x) > .02]
        x *= min(.12 / np.sqrt(np.mean(speech ** 2)), .95 / np.max(np.abs(x)))
        fade = np.linspace(0, 1, int(.01 * rate))
        x[:len(fade)] *= fade
        x[-len(fade):] *= fade[::-1]
        clean = Path(tmp) / 'clean.wav'
        with wave.open(str(clean), 'wb') as w:
            w.setparams((1, 2, rate, 0, 'NONE', ''))
            w.writeframes((x * 32767).astype(np.int16).tobytes())
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(clean), '-ac', '1', '-ar', '22050',
                        '-c:a', 'libmp3lame', '-b:a', '40k', '-map_metadata', '-1', '-write_xing', '1',
                        str(OUT / job['file'])], check=True)
    return len(x) / rate


if __name__ == '__main__':
    # --keep renders only lines missing from index.json and keeps every existing take.
    keep = '--keep' in sys.argv
    args = [a for a in sys.argv[1:] if a != '--keep']
    model = args[0] if args else str(Path.home() / '.cache/piper/ne_NP-google-medium.onnx')
    jobs = assign()
    OUT.mkdir(parents=True, exist_ok=True)
    old = {}
    if keep and (OUT / 'index.json').exists():
        for clip in json.loads((OUT / 'index.json').read_text())['clips']:
            old[(clip['text'], clip['voice'])] = clip
    else:
        for stale in [*OUT.glob('*.wav'), *OUT.glob('*.mp3')]:
            stale.unlink()
    for job in jobs:
        job['file'] = '%d.mp3' % job['id']
        clip = old.get((job['text'], job['voice']))
        if clip and clip['file'] == job['file'] and (OUT / clip['file']).exists():
            job['duration'] = clip['duration']
    todo = [job for job in jobs if 'duration' not in job]
    with ProcessPoolExecutor() as pool:
        durations = list(pool.map(render, todo, [model] * len(todo)))
    for job, duration in zip(todo, durations):
        job['duration'] = round(duration, 2)
    jobs = [{key: job[key] for key in ('id', 'kind', 'group', 'order', 'voice', 'text', 'cue', 'file', 'duration') if key in job}
            for job in jobs]
    manifest = {'model': 'piper ne_NP-google-medium', 'license': 'CC BY-SA 4.0', 'clips': jobs}
    (OUT / 'index.json').write_text(json.dumps(manifest, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(len(jobs), 'clips,', len(todo), 'rendered,', round(sum(job['duration'] for job in jobs)), 'seconds')
