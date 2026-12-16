import Link from "next/link";

import { SelectField } from "@/components/forms/select-field";
import { TextField } from "@/components/forms/text-field";
import { getTenantContext } from "@/modules/tenancy/services/tenant-context";
import { listUsuariosAuditados } from "@/modules/usuarios/queries/list-usuarios-auditados";
import { opcoesDeUsuario } from "@/modules/usuarios/services/opcoes-usuario";

import type { AuditoriaFilter } from "../schemas/auditoria-filter-schema";
import { temFiltroAtivo } from "./filtros-ativos";

type AuditoriaFiltrosProps = {
  filtros: AuditoriaFilter;
  acoes: string[];
  entidades: string[];
};

export async function AuditoriaFiltros({
  filtros,
  acoes,
  entidades,
}: AuditoriaFiltrosProps) {
  const { colegioId } = await getTenantContext();
  const usuarios = await listUsuariosAuditados(colegioId);
  const ativo = temFiltroAtivo(filtros);
  // Remonta quando os filtros mudam (ex.: "Limpar"), senao os campos nao
  // controlados continuariam mostrando os valores anteriores.
  const chave = JSON.stringify({ ...filtros, pagina: undefined });

  return (
    <section
      className="mb-6 rounded-lg border border-slate-200 bg-white p-4 sm:mb-8 sm:p-5"
      key={chave}
    >
      {/* Abre e fecha so no celular, por CSS: funciona sem JavaScript. */}
      <input
        className="peer sr-only md:hidden"
        defaultChecked={ativo}
        id="mostrar-filtros"
        type="checkbox"
      />
      <label
        className="flex min-h-10 cursor-pointer items-center justify-between text-base font-semibold text-slate-950 after:text-sm after:text-navy-800 after:content-['Mostrar'] peer-checked:after:content-['Ocultar'] peer-focus-visible:ring-2 peer-focus-visible:ring-gold-500 md:hidden"
        htmlFor="mostrar-filtros"
      >
        Filtros
      </label>
      <div className="mt-4 hidden peer-checked:block md:mt-0 md:block">
        <div className="mb-5">
          <h2 className="hidden text-base font-semibold text-slate-950 md:block">
            Filtros
          </h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            Refina o registro de auditoria por ação, entidade, usuário e
            período. O escopo é o colégio ativo mais eventos globais de sistema.
          </p>
        </div>
        <form className="grid gap-4 md:grid-cols-2 lg:grid-cols-3" method="get">
          <SelectField
            defaultValue={filtros.acao ?? ""}
            label="Ação"
            name="acao"
            options={[
              { label: "Todas", value: "" },
              ...acoes.map((acao) => ({ label: acao, value: acao })),
            ]}
          />
          <SelectField
            defaultValue={filtros.entidade ?? ""}
            label="Entidade"
            name="entidade"
            options={[
              { label: "Todas", value: "" },
              ...entidades.map((entidade) => ({
                label: entidade,
                value: entidade,
              })),
            ]}
          />
          <SelectField
            defaultValue={filtros.usuarioId ?? ""}
            label="Usuário"
            name="usuarioId"
            options={opcoesDeUsuario(usuarios, filtros.usuarioId)}
          />
          <TextField
            defaultValue={filtros.de ?? ""}
            label="De"
            name="de"
            type="date"
          />
          <TextField
            defaultValue={filtros.ate ?? ""}
            label="Até"
            name="ate"
            type="date"
          />
          <div className="flex items-end gap-3">
            <button
              className="h-10 rounded-md bg-navy-900 px-4 text-sm font-semibold text-white hover:bg-navy-800"
              type="submit"
            >
              Aplicar
            </button>
            <Link
              className="flex h-10 items-center rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              href="/auditoria"
            >
              Limpar
            </Link>
          </div>
        </form>
      </div>
    </section>
  );
}
