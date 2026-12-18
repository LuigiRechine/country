// Contrato dos provedores de consulta de CEP. O restante do sistema depende só disto,
// então trocar ou acrescentar um serviço (ex.: BrasilAPI como reserva) não exige mexer em telas.

export interface CepAddress {
  /** 8 dígitos, sem hífen. */
  cep: string;
  /** Pode vir vazio (CEP geral de município ou de grande usuário). */
  street: string;
  district: string;
  city: string;
  state: string;
  ibgeCode: string | null;
}

export type CepUnavailableReason = 'timeout' | 'network' | 'http_error' | 'invalid_response';

export type CepProviderResult =
  | { status: 'found'; address: CepAddress }
  | { status: 'not_found' }
  | { status: 'unavailable'; reason: CepUnavailableReason };

export interface CepProvider {
  readonly name: string;
  lookup(cep: string): Promise<CepProviderResult>;
}
