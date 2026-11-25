import mapshaper from 'mapshaper';
await mapshaper.runCommands(`-i .data-official/statistical-gis-boundaries-london/ESRI/London_Borough_Excluding_MHW.shp -clean -proj wgs84 -simplify weighted 20% keep-shapes -each 'id=GSS_CODE,name=NAME,category="borough"' -filter-fields id,name,category -o public/data/boroughs.geojson format=geojson`);
