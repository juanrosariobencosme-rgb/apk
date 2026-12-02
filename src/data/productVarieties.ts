const PRODUCT_VARIETIES: { keywords: string[]; varieties: string[] }[] = [
  { keywords: ['papa', 'patata'], varieties: ['Granola', 'Única', 'Criolla', 'Yukon Gold', 'Russet'] },
  { keywords: ['yuca', 'mandioca'], varieties: ['Valencia', 'Mocana', 'Americana'] },
  { keywords: ['yautia'], varieties: ['Blanca', 'Amarilla', 'Lila'] },
  { keywords: ['name'], varieties: ['Diamante', 'Criollo', 'Baboso'] },
  { keywords: ['batata'], varieties: ['Morada', 'Anaranjada', 'Blanca'] },
  { keywords: ['platano', 'guineo'], varieties: ['Barahonero', 'Macho', 'Enano', 'Manzano'] },
  { keywords: ['mango'], varieties: ['Banilejo', 'Kent', 'Keitt', 'Tommy Atkins', 'Mingolo'] },
  { keywords: ['aguacate'], varieties: ['Semil 34', 'Pollock', 'Carla', 'Criollo'] },
  { keywords: ['tomate'], varieties: ['Bugalú', 'Cherry', 'Barceló', 'Ensalada'] },
  { keywords: ['cebolla'], varieties: ['Roja', 'Amarilla', 'Blanca'] },
  { keywords: ['aji', 'pimiento'], varieties: ['Cubanelle', 'Morrón', 'Cachucha', 'Picante'] },
  { keywords: ['habichuela', 'frijol'], varieties: ['Roja', 'Negra', 'Blanca', 'Pinta'] },
  { keywords: ['arroz'], varieties: ['Juma 67', 'Prosequisa 4', 'Cristal 100', 'Yocahu'] },
  { keywords: ['maiz'], varieties: ['Amarillo', 'Blanco', 'Dulce'] },
  { keywords: ['cafe'], varieties: ['Caturra', 'Típica', 'Catuai', 'Bourbon'] },
  { keywords: ['cacao'], varieties: ['Hispaniola', 'Sánchez', 'Trinitario'] },
  { keywords: ['limon'], varieties: ['Persa', 'Criollo', 'Tahití'] },
  { keywords: ['naranja'], varieties: ['Valencia', 'Navel', 'Agria'] },
  { keywords: ['piña'], varieties: ['Española Roja', 'MD-2', 'Cayena Lisa'] },
  { keywords: ['queso'], varieties: ['De hoja', 'De freír', 'Crema', 'Cheddar'] },
  { keywords: ['huevo'], varieties: ['Blanco', 'Marrón', 'Criollo'] },
  { keywords: ['chillo'], varieties: ['Del Atlántico', 'Del Caribe'] },
  { keywords: ['dorado', 'mahi'], varieties: ['Dorado común', 'Dorado de altura'] },
  { keywords: ['camaron'], varieties: ['Camarón blanco', 'Camarón tigre', 'Camarón de río'] },
  { keywords: ['langosta'], varieties: ['Langosta espinosa', 'Langostino'] },
  { keywords: ['cangrejo'], varieties: ['Cangrejo azul', 'Cangrejo moro'] },
  { keywords: ['pulpo'], varieties: ['Pulpo común', 'Pulpo de arrecife'] },
  { keywords: ['calamar'], varieties: ['Calamar común', 'Calamar gigante'] },
];

function normalizeProductName(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function getProductVarieties(productName: string): string[] {
  const normalizedName = normalizeProductName(productName.trim());
  if (!normalizedName) return [];

  return PRODUCT_VARIETIES.find(({ keywords }) =>
    keywords.some((keyword) => normalizedName.includes(normalizeProductName(keyword)))
  )?.varieties || [];
}
