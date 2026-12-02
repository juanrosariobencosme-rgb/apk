import { WarrantyPolicy } from '../types';

export const warrantyPolicyOptions: Array<{
  value: WarrantyPolicy;
  label: string;
  description: string;
}> = [
  {
    value: 'replace_up_to_7_percent_units',
    label: 'Reposición limitada al 7%',
    description:
      'La finca repone hasta el 7% de las unidades de este producto que se comprueben defectuosas.',
  },
  {
    value: 'replace_all_verified_defects',
    label: 'Reposición de defectos comprobados',
    description:
      'La finca repone todas las unidades de este producto cuyos defectos se comprueben.',
  },
  {
    value: 'refund_up_to_7_percent_total',
    label: 'Compensación de hasta el 7%',
    description:
      'La finca coordina una compensación de hasta el 7% del valor de los productos cubiertos con defectos comprobados; no es un reembolso automático.',
  },
  {
    value: 'protection_fee_7_percent',
    label: 'Protección con recargo del 7%',
    description:
      'Se añade un 7% al subtotal de este producto. Ante defectos comprobados, la finca coordina una reposición o solución.',
  },
  {
    value: 'custom',
    label: 'Condiciones personalizadas',
    description: 'La finca debe escribir las condiciones completas de su garantía.',
  },
];

export function getWarrantyPolicyDescription(
  policy?: WarrantyPolicy,
  customTerms?: string
): string {
  if (!policy) return 'Este producto no tiene una garantía específica configurada.';
  if (policy === 'custom') {
    return customTerms?.trim() || 'Condiciones personalizadas pendientes de completar.';
  }
  return warrantyPolicyOptions.find((option) => option.value === policy)?.description ||
    'Consulta con la finca las condiciones de garantía.';
}
