import type { AdminRole, ColorSwatch, PermissionKey, SiteConfigData } from './types';

export const ESSENTIAL_COLORS: ColorSwatch[] = [
  { name: 'Red', hex: '#b72632' },
  { name: 'Crimson', hex: '#9e1b32' },
  { name: 'Maroon', hex: '#6d1026' },
  { name: 'Wine', hex: '#541e29' },
  { name: 'Pink', hex: '#cf7d9b' },
  { name: 'Rose', hex: '#c87888' },
  { name: 'Magenta', hex: '#a82068' },
  { name: 'Orange', hex: '#da762d' },
  { name: 'Coral', hex: '#e06855' },
  { name: 'Peach', hex: '#efb296' },
  { name: 'Yellow', hex: '#d4b400' },
  { name: 'Mustard', hex: '#c39318' },
  { name: 'Gold', hex: '#b18b52' },
  { name: 'Green', hex: '#39704d' },
  { name: 'Emerald', hex: '#1e6b4a' },
  { name: 'Olive', hex: '#6b7a59' },
  { name: 'Mint', hex: '#8ec5a8' },
  { name: 'Teal', hex: '#348b8b' },
  { name: 'Peacock Blue', hex: '#1e6478' },
  { name: 'Blue', hex: '#4365a0' },
  { name: 'Royal Blue', hex: '#24468e' },
  { name: 'Navy', hex: '#273657' },
  { name: 'Sky Blue', hex: '#7aa9cf' },
  { name: 'Purple', hex: '#8060a0' },
  { name: 'Lavender', hex: '#a78ec3' },
  { name: 'Brown', hex: '#80533e' },
  { name: 'Bronze', hex: '#8c5a32' },
  { name: 'Beige', hex: '#d9c7a7' },
  { name: 'Cream', hex: '#f3ebd9' },
  { name: 'Ivory', hex: '#f8f3e9' },
  { name: 'Black', hex: '#282422' },
  { name: 'Grey', hex: '#7f7d79' },
  { name: 'Silver', hex: '#c0c2c9' },
  { name: 'White', hex: '#ffffff' }
];

export const SAREE_TYPE_CATEGORIES: Record<'Silk Saree' | 'Normal Saree', string[]> = {
  'Silk Saree': ['Kanchipuram silk saree', 'Bridal silks'],
  'Normal Saree': ['Cotton sarees', 'Soft silks']
};

export const CANONICAL_CATEGORIES = [
  'Kanchipuram silk saree',
  'Bridal silks',
  'Cotton sarees',
  'Soft silks'
] as const;

export const CANONICAL_COLLECTIONS = [
  'Premium Collection',
  'Bridal Collection',
  'Festive Heritage Collection',
  'Master Weaver Heirloom Edition',
  'Pure Handlooms',
  'Linen & Soft Silk Edit'
] as const;

export const TAX_CLASSIFICATIONS = [
  { value: 'silk_saree', label: 'Pure Silk Saree (HSN 5007)', defaultHsn: '5007' },
  { value: 'cotton_saree', label: 'Cotton / Handloom Cotton Saree (HSN 5208)', defaultHsn: '5208' },
  { value: 'soft_silk_saree', label: 'Soft Silk / Blended Silk Saree (HSN 5407)', defaultHsn: '5407' },
  { value: 'blouse_piece', label: 'Unstitched Blouse Piece (HSN 5007)', defaultHsn: '5007' }
] as const;

export const SAREE_HIGHLIGHTS = [
  'Handwoven Pure Kanchipuram Silk with traditional Korvai temple borders and rich antique gold zari pallu.',
  'Exquisite Banarasi Katan Silk featuring intricate floral jaal weaving and kadhwa craftsmanship.',
  'Featherlight Soft Silk saree with subtle shimmer, fluid drape, and contemporary dual-tone border.',
  'Heritage Paithani Silk with signature peacock and lotus motifs handwoven on a pure gold zari pallu.',
  'Bridal Heirloom Pure Kanjivaram in auspicious bridal tones with heavy brocade and unbroken zari work.',
  'Pure Organic Linen Silk saree with breathable weave, artistic contrast border, and effortless elegance.',
  'Royal Mysore Crepe Silk with delicate gold buttas and butter-soft featherweight drape.',
  'Traditional Ikkat Silk weave celebrating geometric precision, tie-dyed yarn, and rich cultural roots.',
  'Vintage Antique Zari Tissue Silk saree designed for grand weddings and milestone anniversary celebrations.',
  'Master Weaver Signature Silk saree with authentic Silk Mark certification and heirloom longevity.'
];

export const PRODUCT_NOTES = [
  'Silk Mark Certified: 100% pure natural silk with lab-tested authenticity guarantee.',
  'Authentic Handloom Piece: Woven manually on traditional wooden pit looms by master artisans.',
  'Pure Zari Weave: Tested silver thread electroplated with 24k gold for heirloom luster.',
  'Includes Unstitched Matching Blouse Piece (approx. 0.8m) with matching zari border.',
  'Zero-Defect Inspected: Hand-verified by KPP quality masters before cataloging and packing.',
  'Dry Clean Only: Store wrapped in muslin cloth to preserve natural silk fibers and zari shine.',
  'Direct Manufacturer Guarantee: Authentic pricing with zero intermediary markup.',
  'Bridal Edition: Specially sanctified and packaged in luxury keepsake heirloom box.',
  'Color Fastness Guaranteed: Natural and azo-free dyes crafted to remain vibrant for generations.',
  'Custom Tassels & Fall Included: Finished with traditional handcrafted pallu kuchu and saree fall.'
];

export const ORDER_STATUSES = [
  'placed',
  'confirmed',
  'packed',
  'shipped',
  'delivered',
  'cancelled',
  'return_requested',
  'returned',
  'refunded'
] as const;

export const DEFAULT_SITE_CONFIG: SiteConfigData = {
  hero: {
    videoSrc: '',
    poster: ''
  },
  festival: {
    badge: 'FESTIVAL EDIT · AUSPICIOUS CELEBRATIONS',
    title: 'A beginning wrapped in tradition.',
    description:
      'Embrace the auspicious festival spirit with handwoven KPP silks. Masterfully woven on wooden pit looms with pure Silk Mark certified mulberry yarns and real gold-tested zari, honoring our century-old handloom heritage.',
    image: '',
    buttonText: 'Explore Festive Edit →',
    buttonLink: '/shop?category=Bridal+silks'
  },
  handloomSection: {
    kicker: 'Pure Handlooms · Linen & Soft Silks',
    title: 'Handwoven Linen & Soft Silk Sarees'
  },
  categories: [
    {
      name: 'Kanchipuram silk saree',
      subtitle: 'Heirloom Korvai Masterpiece',
      image: '',
      link: '/shop?category=Kanchipuram+silk+saree'
    },
    {
      name: 'Bridal silks',
      subtitle: 'Made for eternal vows',
      image: '',
      link: '/shop?category=Bridal+silks'
    },
    {
      name: 'Cotton sarees',
      subtitle: 'Everyday elegance, every thread',
      image: '',
      link: '/shop?category=Cotton+sarees'
    },
    {
      name: 'Soft silks',
      subtitle: 'Light as a lovely thought',
      image: '',
      link: '/shop?category=Soft+silks'
    }
  ],
  offers: {
    enabled: false,
    name: 'Special Offers',
    subtitle: 'Curated discounts on pure handlooms',
    image: '',
    link: '/shop?offers=true',
    defaultDiscount: 30,
    items: []
  },
  craft: {
    title: 'Made slowly.\nWorn for a lifetime.',
    description:
      'There is a sacred rhythm to the handloom: the steady click-clack of the wooden shuttle, the gentle tension of silk threads, and the unbroken legacy of master weavers who have perfected their art over generations.',
    videoSrc: '',
    poster: ''
  }
};

export const ROLE_PERMISSIONS: Record<AdminRole, PermissionKey[]> = {
  owner: ['*'],
  administrator: [
    'dashboard:read', 'catalog:read', 'catalog:write', 'catalog:publish',
    'orders:read', 'orders:write', 'orders:refund',
    'inventory:read', 'inventory:write',
    'production:read', 'production:write', 'production:approve_discrepancy',
    'billing:read', 'billing:pos', 'billing:void',
    'gst:read', 'gst:write',
    'accounting:read', 'accounting:close',
    'site:read', 'site:write',
    'settings:read', 'settings:write',
    'audit:read'
  ],
  admin: [
    'dashboard:read', 'catalog:read', 'catalog:write', 'catalog:publish',
    'orders:read', 'orders:write', 'orders:refund',
    'inventory:read', 'inventory:write',
    'production:read', 'production:write', 'production:approve_discrepancy',
    'billing:read', 'billing:pos', 'billing:void',
    'gst:read', 'gst:write',
    'accounting:read', 'accounting:close',
    'site:read', 'site:write',
    'settings:read', 'settings:write',
    'audit:read'
  ],
  inventory_manager: [
    'dashboard:read', 'catalog:read', 'catalog:write', 'orders:read',
    'inventory:read', 'inventory:write', 'production:read'
  ],
  production_manager: [
    'dashboard:read', 'catalog:read', 'inventory:read', 'inventory:write',
    'production:read', 'production:write', 'production:approve_discrepancy'
  ],
  billing_staff: [
    'dashboard:read', 'catalog:read', 'orders:read', 'orders:write',
    'billing:read', 'billing:pos', 'gst:read'
  ],
  accountant: [
    'dashboard:read', 'orders:read', 'orders:refund', 'inventory:read',
    'production:read', 'billing:read', 'billing:void', 'gst:read', 'gst:write',
    'accounting:read', 'accounting:close', 'audit:read'
  ],
  read_only: [
    'dashboard:read', 'catalog:read', 'orders:read', 'inventory:read',
    'production:read', 'billing:read', 'gst:read', 'accounting:read', 'site:read'
  ],
  staff: [
    'dashboard:read', 'catalog:read', 'orders:read', 'inventory:read',
    'production:read', 'billing:read', 'gst:read', 'accounting:read', 'site:read'
  ]
};

export const INDIAN_STATES = [
  { name: 'Tamil Nadu', code: '33' },
  { name: 'Andhra Pradesh', code: '37' },
  { name: 'Karnataka', code: '29' },
  { name: 'Kerala', code: '32' },
  { name: 'Telangana', code: '36' },
  { name: 'Maharashtra', code: '27' },
  { name: 'Delhi', code: '07' },
  { name: 'Gujarat', code: '24' },
  { name: 'West Bengal', code: '19' },
  { name: 'Uttar Pradesh', code: '09' },
  { name: 'Rajasthan', code: '08' },
  { name: 'Puducherry', code: '34' },
  { name: 'Madhya Pradesh', code: '23' },
  { name: 'Punjab', code: '03' },
  { name: 'Haryana', code: '06' },
  { name: 'Odisha', code: '21' },
  { name: 'Assam', code: '18' },
  { name: 'Bihar', code: '10' }
] as const;
