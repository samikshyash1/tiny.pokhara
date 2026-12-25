# Recorded audio

Field recordings that play under the procedural sound: the cabin radio's Nepali music and the
street, market and lake beds. Every file is from [Freesound](https://freesound.org) under CC0 or
CC BY 4.0, as stated on its Freesound page. The files here are trimmed and re-encoded previews;
changes are listed per file.

The personal bus song (`local/bus-radio.mp3`) is not part of this folder and is never shipped.

## Music (`music/`), played as a shuffled playlist on the microbus radio

| File | Title | Author | Licence | Source | Changes |
| --- | --- | --- | --- | --- | --- |
| `village-song.mp3` | Nepali Village Song | dkaufman | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | https://freesound.org/people/dkaufman/sounds/387567/ | Mixed to mono, 80 Hz highpass, fades, levelled to about -19 LUFS, MP3 80 kbps |
| `flute-procession.mp3` | Wedding.wav | \_\_O | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | https://freesound.org/people/__O/sounds/325701/ | Mixed to mono, 70 Hz highpass, fades, levelled to about -18 LUFS, MP3 80 kbps |
| `evening-song.mp3` | God Singing.wav | \_\_O | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | https://freesound.org/people/__O/sounds/325838/ | 15 s to 135 s excerpt, mono, 180 Hz to 4 kHz band limit, noise reduction, fades, levelled to about -20 LUFS, MP3 80 kbps |
| `street-sarangi.mp3` | Sarangi.mp3 | captainnoone | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | https://freesound.org/people/captainnoone/sounds/556679/ | Mixed to mono, 80 Hz highpass, fades, levelled to about -18 LUFS, MP3 80 kbps |

## Ambience (`ambience/`), looped with crossfades under the procedural street

| File | Title | Author | Licence | Source | Changes |
| --- | --- | --- | --- | --- | --- |
| `street.mp3` | Nepal, ihmisiä kadulla / Nepal, children and adults in the city street talking, scooters, bicycles, horns, bells | YleArkisto | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | https://freesound.org/people/YleArkisto/sounds/385127/ | 10 s to 130 s excerpt, 60 Hz highpass, 1 s fades, levelled to about -24 LUFS, stereo MP3 56 kbps |
| `bazaar.mp3` | 14_durbarsquare_kathmandu.WAV | LukeIRL | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | https://freesound.org/people/LukeIRL/sounds/176025/ | 5 s to 125 s excerpt, 70 Hz highpass, 1 s fades, levelled to about -25 LUFS, stereo MP3 56 kbps |
| `lake.mp3` | Tiny waves lapping #1.m4a | guyburns | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | https://freesound.org/people/guyburns/sounds/464798/ | First 90 s, 50 Hz highpass, 1 s fades, levelled to about -28 LUFS, stereo MP3 48 kbps |

`street.mp3` and `bazaar.mp3` are adapted from works licensed under CC BY 4.0; these adaptations
are shared under the same licence with the attribution above. The CC0 files need no attribution
but are credited anyway.

## Regenerate

Download each sound's preview from its Freesound page, trim and filter it as listed with
ffmpeg, measure its integrated loudness with `ebur128`, then apply the gain that reaches the
target and encode with `libmp3lame`.
