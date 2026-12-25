// Made-up music for the local stand-in. None of these artists, records or songs exist.
const ARTISTS = `Hollow Pines|indie folk,chamber folk|The Year of Small Fires;Lanterns Out
Marta Vey|art pop,indie pop|Glass Appetite;Second Skin Season
The Paper Lions|indie rock,garage rock|Loud Rooms;Bruise Department
Oda Rask|nordic folk,singer-songwriter|Vinterkart
Kilo Sundays|alternative r&b,neo soul|Slow Traffic;Kitchen Light
Nightbus 47|electronica,uk garage|Last Stop Peckham;Transfer Valid
Sable & Finch|dream pop,shoegaze|Soft Machinery
Ferro Norte|latin alternative,cumbia|Costa Baja;Mapa Roto
Ana Tidewell|singer-songwriter,indie folk|Postage Due;House With No Hallway
Gravel Choir|post-rock,slowcore|Tonnage
Juno Halloran|bedroom pop,indie pop|Phone Voice;Everyone Left Early
Teo Marsh|contemporary jazz,nu jazz|Blue Hour Committee;Quartet for Nobody
Velvet Ministry|synth-pop,new wave|Exit Interview;Black Telephone
Low Tide Radio|chillwave,indietronica|Weather for Swimmers
Ines Calloway|soul,neo soul|Honest Work;Marigold
Concrete Orchard|post-punk,indie rock|Municipal;No Loitering
DJ Amber Alley|house,deep house|Room Three;Four in the Morning
Sundry Kids|pop punk,emo|Yearbook Weather
Okonjo Brass|afrobeat,jazz funk|Lagos Side Door
Winter Quarters|chamber pop,baroque pop|The Botanist
Pale Harbour|ambient,modern classical|Low Water Mark;Twelve Rooms
Rosa Delmar|flamenco pop,latin pop|Ceniza;Tacones Mojados
Mono District|techno,minimal techno|Zone Fare
The Understudies|power pop,indie rock|Curtain Trouble
Yuki Amari|city pop,j-pop|Neon Laundry;Midnight Vending
Black Cab Hymnal|trip hop,downtempo|Meter Running
Etta Longacre|americana,alt-country|Truck Stop Psalms;Good Gravel
Sixfold|math rock,emo|Folding Chairs
Cosmo Petit|french house,nu disco|Bon Marché
Lena Oskarsdottir|art pop,electronica|Salt Garden
Dry County Line|alt-country,southern rock|Tin Roof Weather
Mirror Kids|indietronica,synth-pop|Same Face
Baptiste Noir|french rap,hip hop|Rue du Four
Harbor & Holm|indie folk,americana|Ferry Songs;Rope and Ladder
Nella Quist|bedroom pop,lo-fi|Soup Season
Static Parade|noise rock,post-punk|Good Signal
Amadou Lune|desert blues,afropop|Sand Clock
Violet Curfew|dark wave,synth-pop|After Eleven
Tamsin Brook|folk,british folk|Hedge School
Prism Repair|idm,electronica|Solder
Big Lagoon|surf rock,garage rock|Wax
Noor Halim|arab pop,alternative r&b|Jasmine Static
The Long Division|progressive rock,art rock|Remainder One
Coral Atlas|tropical house,indietronica|Lighthouse Keepers
Jonah Pike|hip hop,boom bap|Corner Store Economics;Change for a Twenty
Milk Teeth Sermon|grunge,alternative rock|Sweet Rot
Astrid & The Fjords|nordic pop,indie pop|Eleven Hours of Light
Kasper Vinge|modern classical,ambient|Attic Pieces
Golden Hour Union|soul,funk|Overtime
Paloma Reyes|bolero,latin alternative|Cartas Sin Sello
Second Shift|drum and bass,uk garage|Night Rate
Little Meridian|dream pop,indie pop|Pocket Planetarium
Wren Abbott|singer-songwriter,folk|Field Notes
Tokyo Overcoat|city pop,nu disco|Umbrella Stand
Ash Parliament|doom metal,post-metal|Kiln
Desmond Fairweather|vocal jazz,soul jazz|Hat on the Piano
Silver Kiosk|new wave,power pop|Loose Change
Fable County|bluegrass,americana|Barn Dance Rules
Hanna Sol|swedish pop,electropop|Sommarrea
Ghost Tariff|trap,alternative hip hop|Duty Free
Leif & Lava|nordic folk,post-rock|Steam
Matinee Idle|indie pop,twee pop|Half Price Tuesday
Zora Mint|hyperpop,electropop|Error Bouquet
Old Port Quartet|classical,chamber music|Harbour Suite`.split("\n");

const TITLES = `Paper Boats|Ember Days|Carry the Kettle|Snow on the Antenna|Second Helping|Glass Teeth|Appetite|Mirror Tax|Tall Water|Wrong Coat|Loud Rooms|Elbows|Basement Weather|Bruise|Hand Me the Radio|Nattlys|Is og Salt|Fjellvei|Den Lange Veien|Slow Traffic|Kitchen Light|Butter Knife|Leave the Oven On|Sunday Kilo|Transfer Valid|Lower Deck|Route 47|Doors Closing|Night Fare|Soft Machinery|Blanket Fort|Ribbon Static|Everything Humming|Costa Baja|Mapa Roto|Perro de Playa|Agua de Noche|Barrio Sin Reloj|Postage Due|Return to Sender Twice|No Hallway|Spare Key|Porch Weather|Tonnage|Slow Crane|Harbour Lights Out|Phone Voice|Everyone Left Early|Crush on the Cashier|Borrowed Hoodie|Read Receipts|Blue Hour|Committee Meeting|Nobody's Waltz|Six Flights Up|Exit Interview|Black Telephone|Desk Lamp Romance|Office Party 1984|Undertow Etiquette|Weather for Swimmers|Lido|Chlorine|Honest Work|Marigold|Pay Me in Daylight|Same Shoes|Sugar on Credit|Municipal|No Loitering|Grey Escalator|Council Tax|Parking Meter Love|Room Three|Four in the Morning|Smoke Machine Etiquette|Coat Check|Yearbook Weather|Skate Until Dinner|Detention Song|Lagos Side Door|Brass Tax|Generator|The Botanist|Pressed Flowers|Orangery|Low Water Mark|Room Nine|Room Twelve|Tidal|Ceniza|Tacones Mojados|Abanico|Puerta Verde|Zone Fare|Loop Line|Concrete Hour|Curtain Trouble|Break a Leg|Understudy|Neon Laundry|Midnight Vending|Last Train Platform|Umbrella Weather|Meter Running|Rain on the Bonnet|Receipt|Truck Stop Psalms|Good Gravel|Hymn for a Diesel|Wedding Ring Pawnshop|Folding Chairs|Odd Time Out|Seven Eight|Bon Marché|Vitrine|Samedi Encore|Salt Garden|Kelp|White Noise Mother|Tin Roof Weather|County Line|Shotgun Lullaby|Same Face|Copy of a Copy|Rue du Four|Métro Fantôme|Pain au Chocolat|Ferry Songs|Rope and Ladder|Gull|The Harbourmaster|Soup Season|Dishes|Good Signal|Feedback Loop|Test Card|Sand Clock|Caravan Radio|Dune|After Eleven|Curfew|Lipstick on the Fuse Box|Hedge School|Bramble|Nettle Tea|Solder|Voltage Drop|Bit Rot|Wax|Wipeout Sunday|Board Shorts|Jasmine Static|Balcony|Remainder One|Carry the Two|Long Division|Lighthouse Keepers|Coral|Slow Atlas|Corner Store Economics|Change for a Twenty|Lottery Tickets|Two for One|Stoop|Sweet Rot|Gum Disease|Candy Floss Dirge|Eleven Hours of Light|Midsummer Nerves|Attic Piece No. 1|Attic Piece No. 4|Dust Sheet|Overtime|Clock Out|Union Dues|Cartas Sin Sello|Sobre Azul|Night Rate|Double Time|Forklift|Pocket Planetarium|Tiny Saturn|Glow Stars|Field Notes|Owl Pellet|Umbrella Stand|Lost Property|Kiln|Slag|Hat on the Piano|One More, Desmond|Loose Change|Token|Barn Dance Rules|Fiddle Tax|Sommarrea|Glasskiosken|Duty Free|Contraband Smile|Steam|Black Sand|Half Price Tuesday|Popcorn for One|Error Bouquet|404 Kisses|Harbour Suite: I. Fog|Harbour Suite: II. Ropes`.split("|");

const id = (kind, n) => (kind + String(n).padStart(3, "0") + "StandIn0000000000000").slice(0, 22);
// Deterministic numbers, so that every run and every screenshot shows the same history.
export function random(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const image = (name, sizes = [640, 300, 64]) => sizes.map((size) => ({ url: `https://i.scdn.co/image/${name}-${size}`, width: size, height: size }));

const next = random(7);
export const artists = [], albums = [], tracks = [];
ARTISTS.forEach((line, i) => {
  const [name, genres, records] = line.split("|");
  const artist = { id: id("ART", i), name, genres: genres.split(","), popularity: 20 + Math.floor(next() * 60), images: image(`a${i}`, [640, 320, 160]), index: i };
  artists.push(artist);
  for (const record of records.split(";")) {
    const n = albums.length;
    albums.push({ id: id("ALB", n), name: record, images: image(`c${n}`), release_date: `${2008 + Math.floor(next() * 17)}-0${1 + Math.floor(next() * 9)}-1${Math.floor(next() * 9)}`, total_tracks: 8 + Math.floor(next() * 7), album_type: "album", artist });
  }
});
let title = 0;
for (const album of albums) {
  const many = 2 + Math.floor(next() * 3);
  for (let k = 0; k < many; k++) {
    const n = tracks.length;
    tracks.push({ id: id("TRK", n), name: TITLES[title % TITLES.length] + (title >= TITLES.length ? " (Demo)" : ""), duration_ms: 130000 + Math.floor(next() * 190000), popularity: 10 + Math.floor(next() * 60), track_number: k + 1, explicit: next() < 0.08, album, artist: album.artist });
    title++;
  }
}

// Names that break layouts: used by the account "Worst Case".
export const worst = {
  artists: ["The Extraordinarily Long-Winded Orchestra of Northern Bergslagen and Surrounding Municipalities", "Llanfairpwllgwyngyllgogerychwyrndrobwllllantysiliogogogoch", "X", "فرقة البحر الطويل", "さくらと夜のともだちバンド", "Ø", "!!! ??? &&&", "Åsa Öberg-Ängström & Þór Ðæþ"],
  tracks: ["Everything I Never Said to You in the Car Park Behind the Supermarket on the Last Tuesday of October (Live at the Community Centre, 2019 Remaster)", "Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft", "I", "ليلة طويلة جدا بلا قمر", "夜の自動販売機", "10,000 Reasons (feat. Somebody, Somebody Else, A Third Person & The Entire Choir)", "<b>Tag</b> & \"Quote\"", "—"],
};
