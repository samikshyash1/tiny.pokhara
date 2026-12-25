import { landmarkPlaces } from '../geo/places.js';

// Tourist places offered as trip destinations and photo spots, best known first.
export const destinations=['talBarahi','pagoda','davisFalls','gupteshwor','mountainMuseum','bindhyabasini','setiGorge',
  'mahendra','sarangkot','pumdikot','matepani','damside','hallan','begnas']
  .map(id=>landmarkPlaces.find(place=>place.id===id)).filter(Boolean);
