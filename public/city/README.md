# Pokhara geographical database

© OpenStreetMap contributors. The processed database in this directory is available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). See [OpenStreetMap copyright and sources](https://www.openstreetmap.org/copyright). Derived from the [Geofabrik Nepal extract](https://download.geofabrik.de/asia/nepal.html).

The entire modified database is supplied here in machine-readable form. Download manifest.json and all gzip-compressed JSON files in the version directory. The graph contains road ways and turn restrictions. Places contains named records and spatial associations. Each 14-x-y file contains geographical features in projected local metres, with longitude and latitude retained for the place index. The manifest records source date and SHA-256. The compiler is in scripts/geo/build.py.

These files include selected tags, projected geometry, computed associations and partitions. The application estimates missing dimensions and appearance at runtime. This license notice concerns the database. The separate elevation tiles and external photos have their own data terms.
