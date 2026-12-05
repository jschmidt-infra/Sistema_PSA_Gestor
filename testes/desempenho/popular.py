#!/usr/bin/env python3
"""Popula uma instância de ensaio do PSA Gestor com uma base representativa, pela própria API.

Cria contas de técnico e gestor, configura os parâmetros demonstrativos do primeiro projeto e,
para cada propriedade: produtor, propriedade, levantamento hídrico, diagnóstico concluído,
cálculo e croqui. Parte das propriedades recebe contrato com PDF gerado, aprovação e pagamentos.

Uso (somente contra um ambiente de ensaio, nunca na implantação real):
  ADMIN_EMAIL=... ADMIN_SENHA=... python3 -I popular.py http://127.0.0.1:18180 \
      --propriedades 400 --contratos 300
As senhas das contas criadas ficam em CONTAS_ARQUIVO (padrão: contas-ensaio.json na pasta atual,
permissão 600); execute fora do repositório.
"""

import argparse
import datetime as dt
import http.cookiejar
import json
import os
import secrets
import struct
import sys
import time
import urllib.error
import urllib.request
import zlib
from concurrent.futures import ThreadPoolExecutor


class Sessao:
    def __init__(self, base):
        self.api = base.rstrip("/") + "/api/v1"
        self.jar = http.cookiejar.CookieJar()
        self.http = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))
        self.csrf = None

    def _req(self, metodo, rota, corpo=None, tipo="application/json", esperado=(200, 201)):
        dados = corpo
        if corpo is not None and tipo == "application/json":
            dados = json.dumps(corpo).encode()
        req = urllib.request.Request(self.api + rota, data=dados, method=metodo)
        if dados is not None:
            req.add_header("Content-Type", tipo)
        if metodo != "GET":
            if self.csrf is None:
                self.renovar_csrf()
            req.add_header(self.csrf[0], self.csrf[1])
        try:
            with self.http.open(req, timeout=60) as r:
                texto = r.read()
                return json.loads(texto) if texto and r.headers.get_content_type() == "application/json" else None
        except urllib.error.HTTPError as e:
            if e.code in esperado:
                return None
            raise RuntimeError(f"{metodo} {rota}: HTTP {e.code} {e.read()[:300]!r}") from None

    def renovar_csrf(self):
        with self.http.open(self.api + "/auth/csrf", timeout=30) as r:
            c = json.loads(r.read())
        self.csrf = (c["headerName"], c["token"])

    def entrar(self, email, senha):
        self.renovar_csrf()
        self._req("POST", "/auth/login", {"email": email, "senha": senha})
        self.renovar_csrf()  # o login troca a sessão e invalida o token
        return self

    def get(self, rota):
        return self._req("GET", rota)

    def post(self, rota, corpo=None, esperado=(200, 201)):
        return self._req("POST", rota, corpo, esperado=esperado)

    def put(self, rota, corpo):
        return self._req("PUT", rota, corpo)

    def upload(self, rota, campos, arquivo, nome, mime):
        limite = "----psa" + secrets.token_hex(8)
        partes = []
        for k, v in campos.items():
            partes.append(f'--{limite}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode())
        partes.append(
            f'--{limite}\r\nContent-Disposition: form-data; name="arquivo"; filename="{nome}"\r\n'
            f"Content-Type: {mime}\r\n\r\n".encode() + arquivo + b"\r\n"
        )
        partes.append(f"--{limite}--\r\n".encode())
        return self._req("POST", rota, b"".join(partes), tipo=f"multipart/form-data; boundary={limite}")


def png(largura=64, altura=64):
    """PNG válido e pequeno, gerado sem bibliotecas externas."""
    bruto = b"".join(
        b"\x00" + bytes(v for x in range(largura) for v in ((x * 4) % 256, (y * 4) % 256, 120))
        for y in range(altura)
    )

    def bloco(tipo, dados):
        return struct.pack(">I", len(dados)) + tipo + dados + struct.pack(">I", zlib.crc32(tipo + dados))

    return (
        b"\x89PNG\r\n\x1a\n"
        + bloco(b"IHDR", struct.pack(">IIBBBBB", largura, altura, 8, 2, 0, 0, 0))
        + bloco(b"IDAT", zlib.compress(bruto))
        + bloco(b"IEND", b"")
    )


def documento(i):
    return f"{10000000000 + i:011d}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("base")
    ap.add_argument("--propriedades", type=int, default=400)
    ap.add_argument("--contratos", type=int, default=300)
    ap.add_argument("--paralelo", type=int, default=4)
    ap.add_argument("--primeiro", type=int, default=1, help="número do primeiro produtor (para rodar em lotes)")
    args = ap.parse_args()

    admin = Sessao(args.base).entrar(os.environ["ADMIN_EMAIL"], os.environ["ADMIN_SENHA"])
    arquivo_contas = os.environ.get("CONTAS_ARQUIVO", "contas-ensaio.json")
    if os.path.exists(arquivo_contas):
        contas = json.load(open(arquivo_contas))
    else:
        contas = {}
        for perfil, email in (("TECNICO", "tecnico@ensaio.test"), ("GESTOR", "gestor@ensaio.test")):
            senha = secrets.token_urlsafe(18)
            admin.post("/usuarios", {"nome": f"{perfil.title()} do ensaio", "email": email,
                                     "perfil": perfil, "ativo": True, "senha": senha})
            contas[perfil] = {"email": email, "senha": senha}
        fd = os.open(arquivo_contas, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w") as f:
            json.dump(contas, f)

    projetos = admin.get("/projetos?page=0&size=100")["items"]
    localidades = admin.get("/localidades?page=0&size=100")["items"]
    projeto = projetos[0]["id"]
    perguntas = [
        {"id": f"p{g}{q}", "texto": f"Indicador {g}.{q}", "obrigatoria": True, "peso": "0.100000",
         "alternativas": [{"id": "a1", "texto": "Atende", "valor": "1.000000"},
                          {"id": "a2", "texto": "Atende parcialmente", "valor": "0.500000"},
                          {"id": "a3", "texto": "Não atende", "valor": "0.000000"}]}
        for g in range(1, 3) for q in range(1, 6)
    ]
    admin.put(f"/projetos/{projeto}/parametros", {
        "valorHectare": "20000.00", "percentual": "0.04", "metodologia": "DEMONSTRACAO_SOMA_PONDERADA",
        "grupos": [{"id": f"g{g}", "nome": f"Grupo {g}", "perguntas": perguntas[(g - 1) * 5:g * 5]} for g in range(1, 3)],
    })

    hoje = dt.date.today()
    imagem = png()

    def tecnico():
        return Sessao(args.base).entrar(contas["TECNICO"]["email"], contas["TECNICO"]["senha"])

    def gestor():
        return Sessao(args.base).entrar(contas["GESTOR"]["email"], contas["GESTOR"]["senha"])

    g = gestor()
    g.post(f"/projetos/{projeto}/aportes", {"tipo": "SALDO_INICIAL", "dataAporte": hoje.isoformat(),
                                             "valor": "50000000.00", "descricao": "Saldo do ensaio de desempenho"},
           esperado=(200, 201, 409, 422))

    def cadastrar(i, t):
        prod = t.post("/produtores", {"nome": f"Produtor {i:04d}", "documento": documento(i),
                                      "endereco": f"Linha {i % 40}, interior", "telefone": f"5199{i:07d}"})["id"]
        area = f"{5 + i % 45}.0000"
        prop = t.post("/propriedades", {"nome": f"Propriedade {i:04d}", "produtorId": prod,
                                        "localidadeId": localidades[i % len(localidades)]["id"],
                                        "areaTotal": area, "carSituacao": "NAO_POSSUI"})["id"]
        t.put(f"/propriedades/{prop}/levantamento-hidrico", {"situacao": "AUSENTES"})
        diag = t.post(f"/propriedades/{prop}/diagnosticos", {"projetoId": projeto, "dataVisita": hoje.isoformat()})["id"]
        t.put(f"/diagnosticos/{diag}/respostas", {"respostas": [
            {"perguntaId": p["id"], "alternativaId": ("a1", "a2", "a3")[(i + k) % 3]} for k, p in enumerate(perguntas)]})
        t.post(f"/diagnosticos/{diag}/concluir")
        contratada = f"{1 + i % 5}.0000"
        calc = t.post("/calculos", {"diagnosticoId": diag, "areaContratada": contratada})["id"]
        croqui = t.upload(f"/propriedades/{prop}/croquis", {"areaPsa": contratada}, imagem, "croqui.png", "image/png")["id"]
        return {"i": i, "calculo": calc, "croqui": croqui}

    def contratar(item, gs):
        i = item["i"]
        inicio = hoje - dt.timedelta(days=i % 200)
        fim = inicio + dt.timedelta(days=365 + (i % 3) * 365)
        c = gs.post("/contratos", {"projetoId": projeto, "calculoId": item["calculo"], "croquiId": item["croqui"],
                                   "inicio": inicio.isoformat(), "fim": fim.isoformat()})["id"]
        gs.post(f"/contratos/{c}/gerar-documento")
        gs.post(f"/contratos/{c}/aprovar", {"exercicio": inicio.year})
        comp = gs.get(f"/contratos/{c}/compromissos")["items"][0]
        valor = int(comp["valor"].replace(".", "")) // (2 + i % 3)  # centavos de uma parcela
        for parcela in range(1 + i % 3):
            gs.post("/pagamentos", {"compromissoId": comp["id"], "projetoId": projeto,
                                    "valor": f"{valor // 100}.{valor % 100:02d}",
                                    "dataPagamento": max(inicio, hoje - dt.timedelta(days=parcela * 30)).isoformat(),
                                    "referencia": f"Parcela {parcela + 1}",
                                    "chaveOperacao": f"ensaio-{c:06d}-{parcela}-{secrets.token_hex(4)}"})

    inicio = time.monotonic()
    sessoes_t = [tecnico() for _ in range(args.paralelo)]
    with ThreadPoolExecutor(args.paralelo) as ex:
        itens = list(ex.map(lambda i: cadastrar(i, sessoes_t[i % args.paralelo]), range(args.primeiro, args.primeiro + args.propriedades)))
    print(f"{len(itens)} propriedades com diagnóstico, cálculo e croqui em {time.monotonic() - inicio:.0f} s", flush=True)

    inicio = time.monotonic()
    sessoes_g = [gestor() for _ in range(args.paralelo)]
    alvo = itens[: args.contratos]
    with ThreadPoolExecutor(args.paralelo) as ex:
        list(ex.map(lambda it: contratar(it, sessoes_g[it["i"] % args.paralelo]), alvo))
    print(f"{len(alvo)} contratos aprovados com pagamentos em {time.monotonic() - inicio:.0f} s", flush=True)


if __name__ == "__main__":
    sys.exit(main())
