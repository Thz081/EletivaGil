import "dotenv/config";
import { drizzle } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";
import mysql from "mysql2/promise";

// Aplica as migrações com o que já existe na imagem de produção, sem o drizzle-kit
async function aplicarMigracoes() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Configure DATABASE_URL");

  const conexao = await mysql.createConnection(url);
  try {
    await migrate(drizzle(conexao), { migrationsFolder: "./drizzle" });
    console.log("Migrações aplicadas.");
  } finally {
    await conexao.end();
  }
}

aplicarMigracoes().catch(error => {
  console.error("Não foi possível aplicar as migrações:", error);
  process.exitCode = 1;
});
