/* ---------------------------------------------------------------------------------------------
 * Starter catalogue.
 * Shown only while the shop's database has no catalogue yet (or cannot be reached). Once the owner saves
 * a catalogue in the admin portal, visitors see that one instead. It is plain data, kept out of app.js so
 * the page logic stays readable. Loaded before app.js (see index.html) so DEFAULT_SAREES is defined by then.
 * The same designs are stored for the database in backend/seed/storefront.seed.json.
 * ------------------------------------------------------------------------------------------- */
const DEFAULT_SAREES = [
{
id: 'sbt-kc-01',
title: 'Sindoor Bridal Temple Korvai',
cluster: 'Kanchipuram',
price: 24800,
sareeId: 'SBT-KC-2026-4101',
weave: '3-Ply Mulberry Pattu • Silver-Gold Zari',
defaultRingColour: 1,
featured: true,
badge: 'Master Loom Signature',
image: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=900&q=85',
fallbackImage: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=900&q=85',
fallbackGrad: 'linear-gradient(145deg, #8B1E24 0%, #581016 60%, #C69338 100%)',
swatches: [
{ name: 'Sindoor Crimson', hex: '#8E1B20' },
{ name: 'Temple Gold', hex: '#D4A838' },
{ name: 'Deep Maroon', hex: '#4E0D12' }
]
},
{
id: 'sbt-el-02',
title: 'Elampillai Swarna Rekha Soft Pattu',
cluster: 'Elampillai',
price: 11900,
sareeId: 'SBT-EL-2026-4108',
weave: '2-Ply Mulberry Pattu • Tissue Zari Buttas',
defaultRingColour: 0,
featured: true,
badge: 'Elampillai Guild',
image: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=900&q=85',
fallbackImage: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=900&q=85',
fallbackGrad: 'linear-gradient(145deg, #D9A441 0%, #9E6B16 62%, #F1D384 100%)',
swatches: [
{ name: 'Champagne Gold', hex: '#DFBA5E' },
{ name: 'Turmeric Yellow', hex: '#C88A1E' },
{ name: 'Kumkum Red', hex: '#9E2228' }
]
},
{
id: 'sbt-kc-03',
title: 'Mayil Chakram Emerald & Zari Pattu',
cluster: 'Kanchipuram',
price: 21500,
sareeId: 'SBT-KC-2026-4115',
weave: '3-Ply Mulberry Pattu • Jacquard Peacock Medallions',
defaultRingColour: 2,
featured: true,
badge: 'Heirloom Edition',
image: 'https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=900&q=85',
fallbackImage: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=900&q=85',
fallbackGrad: 'linear-gradient(145deg, #14533C 0%, #0D3526 62%, #D4A94E 100%)',
swatches: [
{ name: 'Peacock Emerald', hex: '#14533C' },
{ name: 'Antique Zari', hex: '#C69A32' },
{ name: 'Rani Pink', hex: '#A61C4C' }
]
},
{
id: 'sbt-dh-04',
title: 'Dharmavaram Bridal Amber & Wine',
cluster: 'Dharmavaram',
price: 17400,
sareeId: 'SBT-DH-2026-4122',
weave: 'Heavy Bridal Pattu • Broad Contrast Border',
defaultRingColour: 3,
featured: true,
badge: 'Muhurtham Pick',
image: 'https://images.unsplash.com/photo-1594633312681-425c7b97ccd1?auto=format&fit=crop&w=900&q=85',
fallbackImage: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=900&q=85',
fallbackGrad: 'linear-gradient(145deg, #A61C4C 0%, #5A1426 62%, #D4A838 100%)',
swatches: [
{ name: 'Saffron Amber', hex: '#C96A1B' },
{ name: 'Mulberry Wine', hex: '#5A1426' },
{ name: 'Pure Gold', hex: '#D4A838' }
]
},
{
id: 'sbt-gd-05',
title: 'Gadwal Kuttu Ivory & Sindoor Border',
cluster: 'Gadwal',
price: 15800,
sareeId: 'SBT-GD-2026-4130',
weave: 'Sico-Silk Body • Pure Kanchi Silk Kuttu Border',
defaultRingColour: 1,
featured: true,
badge: 'Kuttu Interlock',
image: 'https://images.unsplash.com/photo-1609357605129-26f69add5d6e?auto=format&fit=crop&w=900&q=85',
fallbackImage: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=900&q=85',
fallbackGrad: 'linear-gradient(145deg, #9E2228 0%, #5B1218 60%, #D9A441 100%)',
swatches: [
{ name: 'Raw Tussar Ivory', hex: '#EFE5D1' },
{ name: 'Sindoor Red', hex: '#8B1A20' },
{ name: 'Burnished Gold', hex: '#B88924' }
]
},
{
id: 'sbt-el-06',
title: 'Elampillai Neelambari Midnight Zari',
cluster: 'Elampillai',
price: 13200,
sareeId: 'SBT-EL-2026-4139',
weave: '2-Ply Mulberry Pattu • Silver-Gold Floral Jaal',
defaultRingColour: 0,
featured: true,
badge: 'Evening Reception',
image: 'https://images.unsplash.com/photo-1583391733981-8b530b760347?auto=format&fit=crop&w=900&q=85',
fallbackImage: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=900&q=85',
fallbackGrad: 'linear-gradient(145deg, #1B2845 0%, #0E172A 60%, #D4A838 100%)',
swatches: [
{ name: 'Neelambari Indigo', hex: '#1B2845' },
{ name: 'Zari Gold', hex: '#D4A838' },
{ name: 'Lotus Rose', hex: '#B5385A' }
]
},
{
id: 'sbt-kc-07',
title: 'Kanchipuram Vairaoosi Lotus Pink',
cluster: 'Kanchipuram',
price: 23200,
sareeId: 'SBT-KC-2026-4144',
weave: '3-Ply Mulberry Pattu • Needle-Fine Zari Stripes',
defaultRingColour: 3,
featured: true,
badge: 'Vairaoosi Craft',
image: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=900&q=85',
fallbackImage: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=900&q=85',
fallbackGrad: 'linear-gradient(145deg, #C23B67 0%, #7C1B3D 62%, #E8C068 100%)',
swatches: [
{ name: 'Lotus Pink', hex: '#C23B67' },
{ name: 'Mustard Gold', hex: '#C79628' },
{ name: 'Forest Green', hex: '#1B4D38' }
]
},
{
id: 'sbt-ct-08',
title: 'Chettinad & Salem Korvai Cotton',
cluster: 'Cotton',
price: 4850,
sareeId: 'SBT-CT-2026-4160',
weave: '100s Combed Cotton • Temple Zari Border',
defaultRingColour: 2,
featured: true,
badge: 'Pure Cotton',
image: 'https://images.unsplash.com/photo-1609357605129-26f69add5d6e?auto=format&fit=crop&w=900&q=85',
fallbackImage: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=900&q=85',
fallbackGrad: 'linear-gradient(145deg, #1E5641 0%, #103225 60%, #D4A838 100%)',
swatches: [
{ name: 'Peacock Teal', hex: '#14533C' },
{ name: 'Kumkum Border', hex: '#8E1B20' },
{ name: 'Ochre Gold', hex: '#D4A838' }
]
}
];
