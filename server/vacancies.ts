/** Envia as vagas atualizadas a quem está com a página aberta. */
export async function broadcast(): Promise<void> {
  try {
    // Importado sob demanda: _core/index depende dos roteadores
    const { broadcastVacancies } = await import("./_core/index");
    await broadcastVacancies();
  } catch (error) {
    console.error("Não foi possível atualizar as vagas ao vivo:", error);
  }
}
