export function getTenantNamespace(teamId) {
  return `team-${String(teamId)}`;
}

export function getTenantDocumentFilter(teamId) {
  return { teamId };
}

export function getTenantVectorFilter(teamId) {
  return { tenantId: { $eq: String(teamId) } };
}
