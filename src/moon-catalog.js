// Locally bundled equirectangular imagery. Axes are SEMIAXES (km), never diameters.
// Rounded physical dimensions: NASA/JPL satellite physical parameters and NASA
// moon fact sheets. Ellipsoids approximate irregular silhouettes, not shape models.
// https://ssd.jpl.nasa.gov/sats/phys_par/
const JPL_POLICY='https://www.jpl.nasa.gov/jpl-image-use-policy/';
const jplLicense='JPL image-use policy; credit Courtesy NASA/JPL-Caltech; map credits Caltech/JPL/USGS unless noted. No endorsement. Not a blanket public-domain claim.';
function map(id,parent,radiusKm,file,coverage,notes,extra={}) {
 return {id,name:id,parent,radiusKm,texture:`./assets/textures/${id.toLowerCase()}.jpg`,sourceUrl:`https://maps.jpl.nasa.gov/tmaps/pix/${file}.jpg`,sourcePage:`https://maps.jpl.nasa.gov/tmaps/${parent.toLowerCase()}.html`,sourceName:'NASA/JPL Solar System Simulator; Caltech/JPL/USGS',license:jplLicense,licenseUrl:JPL_POLICY,coverage,notes,color:'#bbb9b3',...extra};
}
const cleaned='1440×720 equirectangular cleaned Voyager mosaic; resolution and illumination vary; blank/smoothed regions are data gaps, not surveyed terrain.';
const uranian='1440×720 Voyager 2 grayscale mosaic; observed southern hemisphere only, broad black unmapped northern region.';
export const MOON_CATALOG=[
 {id:'Moon',name:'Moon',parent:'Earth',radiusKm:1737.4,texture:'./assets/textures/moon.jpg',sourceUrl:'https://www.solarsystemscope.com/textures/download/2k_moon.jpg',sourcePage:'https://www.solarsystemscope.com/textures/',sourceName:'Solar System Scope / INOVE, based on NASA data',license:'CC BY 4.0 — credit Solar System Scope / INOVE; unmodified download.',licenseUrl:'https://creativecommons.org/licenses/by/4.0/',coverage:'2048×1024 global equirectangular map; artist-adjusted NASA-derived imagery.',notes:'Solar System Scope describes adjusted colors and possible fictional gap fill. Not a survey-grade albedo product.',color:'#b7b5b0'},
 map('Phobos','Mars',11.1,'mar1kuu2','1440×720 Viking grayscale equirectangular map; incomplete and uneven coverage.','USGS Viking mosaic wrapped on approximate triaxial ellipsoid; no resolved terrain mesh.',{axesKm:[13.5,11,9.1],color:'#8a8178'}),
 map('Deimos','Mars',6.2,'mar2kuu2','1440×720 Viking grayscale equirectangular map; heavily smoothed and incomplete coverage.','USGS Viking mosaic wrapped on approximate triaxial ellipsoid; no resolved terrain mesh.',{axesKm:[7.8,6,5.1],color:'#a69c8f'}),
 map('Io','Jupiter',1821.6,'jup1vss2','1440×720 Voyager mosaic with Galileo-derived color; polar gaps and historical coverage limitations.','David Seal color adaptation of Caltech/JPL/USGS map. Saturated composite, not calibrated natural color.',{sourceName:'NASA/JPL Solar System Simulator; David Seal, JPL/Caltech; base Caltech/JPL/USGS',color:'#d6bd67'}),
 map('Europa','Jupiter',1560.8,'jup2vss2',cleaned,'Cleaned Voyager mosaic; not a modern Galileo global reconstruction.',{color:'#d6cab5'}),
 map('Ganymede','Jupiter',2634.1,'jup3vss2',cleaned,'Cleaned Voyager mosaic; seams and limited polar coverage retained.',{color:'#a39c91'}),
 map('Callisto','Jupiter',2410.3,'jup4vss2',cleaned,'Cleaned Voyager mosaic; blank regions remain clearly visible.',{color:'#837b70'}),
 map('Mimas','Saturn',198.2,'sat1vss2',cleaned,'Historical Voyager mosaic; prominent northern data gap.',{axesKm:[207.8,196.7,190.6]}),
 map('Enceladus','Saturn',252.1,'sat2vss2',cleaned,'Historical Voyager mosaic; substantial blank regions. Does not show modern Cassini south-pole coverage.',{color:'#e6e6df'}),
 map('Tethys','Saturn',531.1,'sat3vss2',cleaned,'Historical Voyager mosaic; no Cassini imagery included.'),
 map('Dione','Saturn',561.4,'sat4vss2',cleaned,'Historical Voyager mosaic; substantial blank regions retained.'),
 map('Rhea','Saturn',763.5,'sat5vss2',cleaned,'Historical Voyager mosaic; variable illumination and detail.'),
 map('Titan','Saturn',2574.7,'sat6fss1','720×360 fictional atmospheric concept colored from Voyager images; no observed surface map.','ARTIST CONCEPT by David Seal; orange cloud appearance only. Not Cassini radar or surveyed surface.',{sourceName:'NASA/JPL Solar System Simulator; David Seal, JPL/Caltech',color:'#cba46a'}),
 map('Iapetus','Saturn',734.5,'sat8vss2',cleaned,'Historical Voyager mosaic; dark/light asymmetry includes observational illumination and coverage effects.'),
 {id:'Hyperion',name:'Hyperion',parent:'Saturn',radiusKm:135,axesKm:[180,133,103],proceduralRelief:true,texture:null,sourceUrl:'https://science.nasa.gov/saturn/moons/hyperion/',sourceName:'NASA Science physical overview; no texture bundled',license:'No external image asset used.',coverage:'No approved global equirectangular map in this chosen asset set.',notes:'Triaxial silhouette with authored crater relief inspired by its porous appearance. Crater locations and depths are procedural, not surveyed. Cassini imagery exists; the retrieved USGS Voyager map includes annotations and was retained only as a reference.',color:'#9f8d79'},
 map('Miranda','Uranus',235.8,'ura5vuu2',uranian,'USGS Voyager 2 mosaic; black hemisphere denotes missing observations.'),
 map('Ariel','Uranus',578.9,'ura1vuu2',uranian,'USGS Voyager 2 mosaic; black hemisphere denotes missing observations.'),
 map('Umbriel','Uranus',584.7,'ura2vuu2',uranian,'USGS Voyager 2 mosaic; black hemisphere denotes missing observations.',{color:'#7d7a76'}),
 map('Titania','Uranus',788.9,'ura3vuu2',uranian,'USGS Voyager 2 mosaic; black hemisphere denotes missing observations.'),
 map('Oberon','Uranus',761.4,'ura4vuu2',uranian,'USGS Voyager 2 mosaic; black hemisphere denotes missing observations.'),
 map('Triton','Neptune',1353.4,'nep1vuu2','1440×720 equirectangular map stitched from very limited Voyager 2 imagery; extensive black unmapped regions.','USGS map credited to Tammy Becker; only a limited observed portion has detailed terrain.',{color:'#b4aaa1'}),
 {id:'Proteus',name:'Proteus',parent:'Neptune',radiusKm:210,axesKm:[218,208,201],proceduralRelief:true,texture:null,sourceUrl:'https://science.nasa.gov/neptune/moons/proteus/',sourceName:'NASA Science physical overview; no texture bundled',license:'No external image asset used.',coverage:'No approved global equirectangular map in this chosen asset set.',notes:'Triaxial silhouette with authored crater relief. Crater locations and depths are procedural, not surveyed. Voyager 2 images exist; no unrelated moon texture is substituted.',color:'#8d8b86'}
];

