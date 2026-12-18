---
title: 한국어 임베딩 (Korean embedding)
sidebar_position: 5
sidebar_custom_props:
  short: 한국어 임베딩
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import KoreanEmbeddingSurfaceForms from '@site/src/components/viz/rag/embedding/KoreanEmbeddingSurfaceForms';
import KoreanEmbeddingTokenCount from '@site/src/components/viz/rag/embedding/KoreanEmbeddingTokenCount';
import Term from '@site/src/components/Term';

한국어 문서를 <Term>임베딩</Term>으로 검색하면 영어 예제에서는 보이지 않던 문제가 생깁니다. 조사와 어미가 붙어 같은 단어가 여러 모양으로 나오고, 띄어쓰기가 사람마다 다르고, 같은 외래어를 여러 가지로 적고, 질문에 영어 약어가 섞입니다. 이 페이지는 그런 문제가 임베딩과 키워드 검색(<Term>BM25</Term>)에서 각각 어떻게 나타나는지, 모델과 평가 세트를 어떻게 고르는지를 다룹니다.

사내 문서 검색 예제의 문서는 한국어 사내 규정과 게시판 글이고, 후보 모델은 BGE-M3, multilingual-e5-large, Qwen3-Embedding-0.6B, OpenAI text-embedding-3-small입니다. 이런 상황에서 이 내용이 쓰입니다.

- **조사·띄어쓰기에 따라 결과가 바뀜**: "연차 신청"과 "연차신청하려면"의 검색 결과가 다릅니다.
- **표기가 흔들림**: 문서에는 "워크숍", 질문에는 "워크샵"이라고 적혀 있습니다.
- **한영 혼용 질문**: "VPN 접속 안 됨", "OTP 재발급"처럼 영어 약어가 섞인 질문이 많습니다.
- **모델 고르기**: 다국어 모델과 한국어 특화 모델 중 무엇을 쓸지, 무엇으로 비교할지 정해야 합니다.
- **영어 문서 찾기**: 해외 본사 정책이나 영문 매뉴얼을 한국어 질문으로 찾아야 합니다.

## 문제점

사용자가 연차휴가 신청 방법을 묻는 질문은 아래 그림처럼 여러 모양으로 들어옵니다. 가운데 청크는 같고, 둘레의 질문은 실제로 자주 보이는 변형을 종류별로 하나씩 둔 예입니다.

<KoreanEmbeddingSurfaceForms />

그림의 다섯 질문은 사람이 보면 모두 같은 청크를 찾는 질문입니다. 그런데 기계 쪽에서는 글자가 저마다 다릅니다.

- **조사·어미**: 질문의 "신청하려면"과 청크의 "신청한다"는 같은 낱말인데 어미가 달라 글자가 다릅니다. "연차를", "연차는", "연차의"도 조사만 다른 같은 낱말입니다. 한국어는 낱말 뒤에 조사와 어미가 붙어 뜻을 만드는 <Term>교착어</Term>라 한 낱말이 수십 가지 모양으로 나옵니다.
- **띄어쓰기**: "연차휴가신청"을 붙여 쓰거나 "연차 휴 가"처럼 잘못 띄우면 tokenizer가 자르는 위치가 바뀝니다.
- **표기 흔들림**: 문서는 "결재"인데 질문은 "결제"로 잘못 쓰거나, "워크숍/워크샵", "데이터베이스/데이타베이스/DB"처럼 같은 말을 여러 가지로 적습니다.
- **한영 혼용**: 질문은 "휴가 approval 어디서 해?", 문서는 "휴가 결재"입니다.
- **말투**: 질문은 "며칠이야?" 같은 구어체이고 규정은 "부여한다" 같은 문어체입니다.

영어에도 비슷한 일이 있지만 한국어는 조사·어미 때문에 변형의 수가 훨씬 많고, 띄어쓰기 규칙을 지키지 않는 글이 흔합니다. 임베딩 모델은 이런 변형을 어느 정도 흡수하도록 학습되어 있어 BM25보다 강한 편이지만 짧은 질문일수록 한두 글자 차이가 벡터를 크게 바꿉니다. 한국어에서 무엇이 얼마나 문제인지는 tokenizer부터 보면 이해가 쉽습니다.

## tokenizer가 한국어를 자르는 방식

임베딩 모델은 글을 바로 읽지 않고 <Term>tokenizer</Term>가 자른 <Term>token</Term> 조각을 읽습니다. 같은 문장이라도 모델마다 token 수가 다르고, 이 수가 최대 입력 길이와 API 비용을 정합니다.

### 한 음절은 3바이트

한글 음절 하나는 UTF-8로 3바이트입니다. "연차"는 2글자지만 바이트로는 `ec 97 b0 ec b0 a8` 6개입니다. 영어 알파벳은 1글자가 1바이트입니다.

<Term>byte-level BPE</Term> tokenizer(GPT 계열, Qwen 계열이 씀)는 바이트에서 출발해 학습 데이터에서 자주 붙어 나오는 바이트 묶음을 하나의 token으로 합칩니다. 학습 데이터에 한국어가 적었다면 합쳐진 묶음이 적어서 한 음절이 바이트 2~3개짜리 token으로 남습니다. 한국어가 충분히 들어간 tokenizer라면 "연차"나 "휴가" 같은 낱말이 token 하나가 됩니다.

<Term>SentencePiece</Term> tokenizer(XLM-RoBERTa 계열. BGE-M3와 multilingual-e5-large가 씀)는 100개 가까운 언어의 글로 약 25만 개 어휘를 학습해 한국어 낱말 조각이 어휘에 많이 들어 있습니다. 대신 띄어쓰기를 `▁` 표시로 token 안에 넣기 때문에 "연차휴가"와 "연차 휴가"는 서로 다른 token열이 됩니다.

### 같은 문장, 다른 token 수

OpenAI가 GPT-4o를 발표하면서 새 tokenizer(`o200k_base`)와 이전 tokenizer(`cl100k_base`)의 token 수를 언어별 예문으로 비교했습니다. 한국어와 영어 예문을 그대로 옮기면 아래 그림과 같습니다. `cl100k_base`는 OpenAI 쿡북 기준 text-embedding-3-small이 쓰는 tokenizer입니다.

<KoreanEmbeddingTokenCount />

그림의 한국어 예문은 55글자, UTF-8로 125바이트이고 `cl100k_base`로 45 token, `o200k_base`로 27 token입니다. 영어 예문은 82글자(82바이트)이고 27 token에서 24 token입니다. 같은 뜻의 문장인데 `cl100k_base`에서 한국어는 영어보다 token이 1.7배 많고, 새 tokenizer에서는 차이가 거의 사라집니다. tokenizer가 한국어를 얼마나 배웠는지가 token 수를 크게 바꾼다는 뜻입니다.

이 차이가 임베딩 검색에서 문제가 되는 곳은 두 군데입니다.

- **최대 입력 길이**: 청크를 다른 tokenizer로 500 token에 맞춰 잘라 두면, 임베딩 모델 tokenizer로는 더 길어져 뒷부분이 잘릴 수 있습니다. multilingual-e5-large처럼 최대 512 token인 모델에서 특히 조심합니다([입력 다듬기](./input-quality.md)).
- **비용과 처리량**: API는 token 단가로, 자체 서빙은 GPU가 처리하는 token 수로 비용이 정해집니다. 청크 100만 개 × 500 token을 기준으로 잡았는데 실제 token 수가 1.5배라면 비용도 1.5배입니다.

후보 모델의 tokenizer로 내 문서를 직접 세어 보는 것이 가장 정확합니다. 사내 문서 청크 1,000개를 뽑아 평균 token 수를 비교합니다.

```python
from transformers import AutoTokenizer
import tiktoken

texts = sample_chunks(1000)          # 사내 문서 청크 1,000개
tokenizers = {
    "BGE-M3": AutoTokenizer.from_pretrained("BAAI/bge-m3"),
    "multilingual-e5-large": AutoTokenizer.from_pretrained("intfloat/multilingual-e5-large"),
    "Qwen3-Embedding-0.6B": AutoTokenizer.from_pretrained("Qwen/Qwen3-Embedding-0.6B"),
}
for name, tok in tokenizers.items():
    n = [len(tok(t, add_special_tokens=False)["input_ids"]) for t in texts]
    print(name, sum(n) / len(n))

enc = tiktoken.get_encoding("cl100k_base")     # text-embedding-3-small
print("text-embedding-3-small", sum(len(enc.encode(t)) for t in texts) / len(texts))

print(tokenizers["BGE-M3"].tokenize("연차휴가를 신청하려면"))   # 조각이 어떻게 나뉘는지 눈으로 확인
```

같은 청크에서 모델마다 평균 token 수가 다르게 나오면, 청크 크기를 정하는 기준 tokenizer를 실제로 쓸 임베딩 모델의 것으로 맞춥니다.

## BM25와 임베딩이 서로 받쳐 주는 곳

ES 인덱스 `docs`는 `title`·`body`를 한국어 형태소 분석기 <Term>nori</Term>로 색인하고, `embedding` 필드로 kNN 검색을 합니다. nori는 mecab-ko-dic 사전으로 문장을 형태소로 나눕니다. 조사와 어미를 떼어 내므로 "연차휴가를"과 "연차휴가는"이 같은 낱말로 색인되고, 복합명사는 `decompound_mode`에 따라 "연차휴가"를 "연차"와 "휴가"로 나눌 수 있습니다. 설정과 사용자 사전은 [매핑과 분석기](../../../infra/elasticsearch/mapping-analyzer.md)에 있습니다.

```json
GET docs/_analyze
{
  "field": "body",
  "text": "연차휴가를 신청하려면"
}
```

`_analyze`로 실제 색인 token을 확인할 수 있습니다. 질문과 문서가 같은 token을 만드는지가 BM25가 맞히느냐를 정합니다.

두 방식이 강한 곳이 다릅니다. 아래 표는 일반적인 경향이고, 내 데이터에서 어느 쪽이 맞는지는 평가 세트로 확인합니다.

| 변형 | BM25 + nori | 임베딩 |
| --- | --- | --- |
| 조사·어미 ("연차를", "신청하려면") | 형태소 분석으로 떼어 내 대부분 맞힘 | 대체로 흡수 |
| 띄어쓰기 ("연차휴가신청") | 사전에 있는 낱말이면 나눠 냄. 신조어·사내 용어는 사용자 사전 필요 | 대체로 흡수. 짧은 질문에서는 흔들림 |
| 표기 흔들림 ("워크샵", "데이타베이스") | 글자가 다르면 못 맞힘. 동의어 사전으로 보완 | 비슷한 표기는 가깝게 둘 때가 많음 |
| 동의어·말 바꿈 ("며칠" ↔ "일수", "연차" ↔ "연가") | 동의어 사전 없이는 못 맞힘 | 강함 |
| 오류 코드·규정 번호 ("E-4031", "제23조") | 글자가 같으면 정확히 맞힘 | 약함. 비슷한 번호를 헷갈림 |
| 사내 고유 용어·약어 ("ERP-HR", "e-결재") | 글자가 같으면 맞힘 | 모델이 처음 보는 말이면 약함 |
| 한영 혼용 ("VPN 접속", "leave 신청") | 질문과 문서가 같은 언어로 적혔을 때만 맞힘 | 흔한 말은 흡수. 제품명 한글 표기나 한 문장에 섞인 두 언어는 약함 |
| 영어 문서를 한국어로 찾기 | 못 맞힘 | 다국어 모델이면 가능(아래 교차 언어 절) |

BM25는 글자가 맞을 때 정확하고, 임베딩은 글자가 달라도 뜻이 같을 때 강합니다. 그래서 한국어 검색에서는 둘을 함께 쓰는 <Term>hybrid search</Term>가 기본값에 가깝습니다. 합치는 방법은 [필터 검색·하이브리드](../operations/filtered-hybrid-search.md)에, 임베딩이 놓치는 질문 유형은 [임베딩 검색이 놓치는 것](./retrieval-failures.md)에 있습니다.

표기 흔들림과 동의어는 양쪽에서 다른 방법으로 다룹니다. BM25 쪽은 nori 분석기에 동의어 필터와 사용자 사전을 넣고, 임베딩 쪽은 [질의 재작성](./input-quality.md#질의-재작성)으로 표기를 맞추거나 사내 용어 쌍으로 [파인튜닝](./fine-tuning.md)합니다. 두 사전을 따로 만들지 말고 사내 용어 목록 하나를 두고 nori 사전과 재작성 prompt가 같은 목록을 읽게 하면 관리가 쉽습니다.

## 다국어 모델과 한국어 특화 모델

<Term>다국어 임베딩 모델</Term>은 여러 언어를 한 벡터 공간에 넣도록 학습한 모델입니다. 예제의 후보 네 개가 모두 여기에 듭니다. 한국어 특화 모델은 대개 다국어 모델을 한국어 데이터로 더 학습한 것입니다. 2026년 12월 기준 모델 카드에서 확인한 예는 이렇습니다.

| 모델 | 바탕 모델 | 차원 | 최대 입력 | 라이선스 |
| --- | --- | --- | --- | --- |
| `nlpai-lab/KURE-v1` | BAAI/bge-m3를 한국어로 파인튜닝 | 1,024 | 8,192 | MIT |
| `nlpai-lab/KoE5` | intfloat/multilingual-e5-large를 한국어 데이터(ko-triplet-v1.0)로 파인튜닝. `query: `/`passage: ` 접두어 그대로 씀 | 1,024 | 512 | MIT |

두 모델 모두 고려대 NLP&AI 연구실이 공개했습니다. 바탕 모델과 차원이 같아도 벡터 공간은 다르므로 KURE-v1으로 바꾸려면 BGE-M3로 만든 벡터를 전부 다시 만들어야 합니다.

고를 때 보는 것은 이렇습니다.

| 기준 | 다국어 모델 | 한국어 특화 모델 |
| --- | --- | --- |
| 한국어 검색 | 모델마다 차이 큼 | 한국어 공개 세트에서 바탕 모델보다 높다고 보고하는 경우가 많음 |
| 영어·교차 언어 | 학습 범위에 들어 있음 | 한국어 위주로 더 학습해 달라졌을 수 있음. 직접 확인 |
| 유지보수 | 큰 조직이 새 버전을 냄 | 개인·연구실 단위가 많아 갱신 주기를 확인 |
| 접두어·입력 규칙 | 모델 카드대로 | 바탕 모델 규칙을 따르는지 카드에서 확인 |

한국어 특화 모델 카드의 점수는 대개 만든 쪽이 직접 잰 값입니다. 같은 공개 세트라도 평가 설정이 다를 수 있으니, 후보로 올리는 근거로만 쓰고 결정은 내 평가 세트로 합니다. 사내 문서에 영어 매뉴얼이 섞여 있다면 한국어 점수만 보지 말고 영어 문서를 찾는 질문도 평가 세트에 넣습니다.

## 한국어 검색 평가 세트

공개 평가 세트는 후보를 좁힐 때 씁니다. KURE-v1 모델 카드가 쓰는 한국어 세트 여덟 개(Ko-StrategyQA, AutoRAGRetrieval, MIRACLRetrieval, MrTidyRetrieval, PublicHealthQA, BelebeleRetrieval, MultiLongDocRetrieval, XPQARetrieval)의 내용과 주의점은 [내 데이터로 품질 재기](./measuring-quality.md#공개-리더보드와-한국어-평가-세트)에 정리했습니다. 한국어 관점에서는 세트마다 보는 것이 다릅니다.

| 보고 싶은 것 | 볼 세트 | 이유 |
| --- | --- | --- |
| 사내 문서와 비슷한 글 | AutoRAGRetrieval | 금융·공공·의료·법률·커머스 PDF에서 만든 세트(질문 114개, 문서 720개)라 위키백과 세트보다 실무 문서에 가까움 |
| 긴 청크 | MultiLongDocRetrieval | 청크를 길게 잡을 계획이면 긴 입력에서의 성능을 따로 봄 |
| 교차 언어 | XPQARetrieval의 `kor-eng`, `eng-kor` 부분 | 상품 질의응답이라 분야는 다르지만 한국어와 영어 사이 검색을 직접 잼 |

공개 세트는 맞춤법이 바르거나 번역된 질문이 많아서, 이 페이지 첫 그림 같은 변형은 잘 들어 있지 않습니다. 공개 세트에서 상위인 모델 2~3개를 골라 내 평가 세트(질문 200개)로 최종 비교하고, 그 평가 세트에는 조사·띄어쓰기·표기·한영 혼용·구어체 변형을 골고루 넣습니다. 질의 로그에서 실제 질문을 뽑으면 이런 변형이 저절로 들어옵니다.

## 교차 언어 검색: 영어 문서를 한국어로 찾기

<Term>교차 언어 검색</Term>은 질문과 문서의 언어가 다른 검색입니다. 사내에 해외 본사의 영문 보안 정책이나 장비 매뉴얼이 있고, 직원은 한국어로 "노트북 반출 규정"을 묻는 경우입니다.

BM25는 글자가 맞아야 하므로 한국어 질문으로 영어 문서를 찾지 못합니다. 다국어 임베딩 모델은 여러 언어의 같은 뜻 문장을 가까운 벡터로 두도록 학습해서 한국어 질문 벡터가 영어 문서 벡터 근처에 올 수 있습니다. BGE-M3 모델 카드는 100개 이상의 언어를 지원한다고 적고 교차 언어 검색 세트 MKQA의 결과를 보여 줍니다.

교차 언어 검색에는 세 가지 방법이 있고 섞어 쓰기도 합니다.

| 방법 | 하는 일 | 대가 |
| --- | --- | --- |
| 다국어 임베딩 그대로 | 한국어 질문을 그대로 임베딩해 영어 청크와 비교 | 추가 비용 없음. 같은 언어 검색보다 점수가 낮게 나오는 경향이 있어 언어가 섞인 결과에서 영어 문서가 밀리기 쉬움 |
| 질문 번역 | LLM으로 질문을 영어로 옮겨 한 번 더 검색하고 결과를 합침 | 질의마다 LLM 호출. 영어 쪽은 BM25도 쓸 수 있음 |
| 문서 번역·요약 | 색인 때 영어 청크에 한국어 요약을 붙이거나 번역본을 따로 색인 | 색인 비용. 문서가 바뀔 때마다 다시 |

첫 번째 방법에서 생기는 일을 작은 예로 봅니다. 설명용 값입니다. "노트북 반출 규정"으로 검색하니 한국어 청크 "출장 시 노트북 지참 안내"가 0.82, 영어 청크 "Laptop removal policy"가 0.78로 나왔습니다. 영어 청크가 실제 답인데 한국어 청크가 앞섭니다. 같은 언어끼리 점수가 조금씩 높게 나오는 경향이 있으면 영어 문서는 순위에서 밀립니다. 이럴 때는 언어별로 따로 상위 k개를 뽑아 합치거나, 질문 번역으로 영어 검색을 한 번 더 하고 [리랭커](../advanced-rag.md)로 순서를 다시 매깁니다.

ES 매핑도 함께 봅니다. 영어 문서의 `body`를 nori로 분석하면 영어 낱말의 어간 처리가 되지 않습니다. 언어별로 분석기를 다르게 둔 필드(`body.en`에 english 분석기)를 두는 방법은 [매핑과 분석기](../../../infra/elasticsearch/mapping-analyzer.md)에 있습니다. 교차 언어 성능은 평가 세트에 "답이 영어 문서에 있는 한국어 질문"을 따로 30~50개 넣어 그 부분의 recall@10을 따로 봅니다. 전체 평균에 섞이면 잘 보이지 않습니다.

## 흔한 실수

- **청크 크기를 다른 tokenizer로 잽니다.** 한국어는 tokenizer마다 token 수 차이가 커서 최대 입력을 넘기 쉽습니다. 임베딩 모델의 tokenizer로 셉니다.
- **임베딩만 쓰고 BM25를 뺍니다.** 오류 코드, 규정 번호, 사내 고유 용어를 놓칩니다. 한국어 검색은 nori BM25와 함께 씁니다.
- **BM25만 쓰고 동의어를 안 챙깁니다.** "워크샵"과 "워크숍", "연차"와 "연가"를 서로 못 찾습니다. nori 동의어 사전이나 임베딩으로 보완합니다.
- **한국어 특화 모델 카드의 점수만 보고 바꿉니다.** 직접 잰 값이고 공개 세트는 사내 문서와 성격이 다릅니다. 내 평가 세트로 다시 잽니다.
- **평가 세트를 맞춤법이 바른 질문으로만 채웁니다.** 실제 질문은 띄어쓰기가 틀리고 구어체입니다. 질의 로그에서 질문을 뽑아 넣습니다.
- **교차 언어 질문을 전체 평균에 섞어 봅니다.** 영어 문서 질문만 따로 떼어 recall을 봐야 문제가 보입니다.

## 정리

1. 한국어 질문은 조사·어미, 띄어쓰기, 표기, 한영 혼용, 구어체로 같은 뜻이 여러 모양이 됨
2. tokenizer가 token 수를 정함
   - 한글 한 음절은 UTF-8 3바이트. 한국어를 덜 배운 byte-level BPE는 음절 하나를 여러 token으로 자름
   - OpenAI 예문: 같은 한국어 문장이 `cl100k_base` 45 token, `o200k_base` 27 token
   - 청크 길이와 비용은 실제로 쓸 임베딩 모델의 tokenizer로 셈
3. nori BM25와 임베딩은 강한 곳이 다름
   - BM25는 조사 분리와 코드·번호·고유 용어에 강하고, 임베딩은 말 바꿈과 표기 흔들림에 강함
   - 한국어 검색은 hybrid가 기본값에 가까움. 사내 용어 목록 하나를 nori 사전과 질의 재작성이 같이 씀
4. 모델은 공개 세트로 후보를 좁히고 내 평가 세트로 정함
   - KURE-v1(BGE-M3 기반), KoE5(e5 기반) 같은 한국어 특화 모델이 있음. 카드 점수는 직접 잰 값
   - 공개 세트 중 AutoRAGRetrieval은 실무 문서와 가깝고, XPQA의 kor-eng 부분은 교차 언어를 잼
5. 영어 문서를 한국어로 찾으려면 다국어 임베딩, 질문 번역, 문서 번역 중 고르고 그 질문만 따로 잼

## 퀴즈

<Quiz items={[
  {
    ask: '"E-4031 오류 해결 방법"과 "워크샵 장소 신청" 두 질문이 있습니다. 문서에는 "E-4031"과 "워크숍"이 적혀 있습니다. nori BM25와 임베딩 중 각 질문을 더 잘 맞힐 것으로 기대되는 쪽은?',
    opts: ['둘 다 BM25', 'E-4031은 BM25, 워크샵은 임베딩', 'E-4031은 임베딩, 워크샵은 BM25'],
    ans: 1,
    why: 'E-4031은 글자가 정확히 같아 BM25가 맞히고, 임베딩은 비슷한 번호를 헷갈리기 쉽습니다. 워크샵/워크숍은 글자가 달라 동의어 사전 없는 BM25는 못 맞히고, 임베딩은 비슷한 표기를 가깝게 두는 경우가 많습니다. 둘을 함께 쓰는 hybrid가 필요한 이유입니다.',
  },
  {
    ask: 'OpenAI 예문에서 한국어 문장은 cl100k_base로 45 token, 같은 뜻의 영어 문장은 27 token입니다. cl100k_base 기준으로 한국어 청크 100만 개의 예상 token 수를 영어 기준 5억 token으로 잡았다면 실제는 대략 얼마로 봐야 합니까?',
    opts: ['약 5억 token 그대로', '약 8.3억 token', '약 3억 token'],
    ans: 1,
    why: '이 예문에서 한국어는 영어의 45 ÷ 27 ≈ 1.67배입니다. 5억 × 1.67 ≈ 8.3억 token입니다. 예문 하나의 비율이라 실제 문서로 다시 세야 하지만, 영어 기준 어림은 한국어 비용을 크게 낮춰 잡습니다.',
  },
  {
    ask: '영어 보안 정책 문서를 한국어 질문으로 찾는데, 비슷한 주제의 한국어 청크가 늘 앞에 옵니다. 먼저 해 볼 만한 것은?',
    opts: ['nori 분석기의 decompound_mode를 바꾼다', '질문을 영어로 옮겨 한 번 더 검색하고 결과를 합친 뒤 리랭커로 다시 정렬한다', '영어 문서를 인덱스에서 뺀다'],
    ans: 1,
    why: 'nori는 한국어 분석기라 영어 문서 검색에 영향이 없습니다. 같은 언어끼리 점수가 높게 나오는 경향 때문에 영어 문서가 밀리는 경우에는 질문 번역으로 영어 검색을 더하고, 합친 후보를 리랭커로 다시 매기는 방법이 흔히 쓰입니다. 효과는 영어 문서 질문만 떼어 낸 recall로 확인합니다.',
  },
]} />

<details>
<summary>더 깊이: 한국어 tokenizer 차이가 생기는 이유, 정규화로 미리 맞추기, 참고한 문서</summary>

**어휘 크기와 언어 비중.** tokenizer는 학습 글에서 자주 나온 조각을 어휘로 넣습니다. 어휘가 같은 크기라면 학습 글에서 한국어 비중이 높을수록 한국어 조각이 많이 들어가 token 수가 줄어듭니다. 어휘를 키우면 여러 언어가 각자 몫을 더 얻습니다. `cl100k_base`에서 `o200k_base`로 어휘를 늘리자 한국어 예문의 token이 45에서 27로 줄어든 것이 이런 예입니다.

**SentencePiece의 띄어쓰기 표시.** SentencePiece는 공백을 `▁`라는 글자로 바꿔 token 안에 넣습니다. 그래서 "▁연차휴가"와 "▁연차", "▁휴가"는 다른 token열이 됩니다. 모델이 학습 중에 두 표기를 모두 많이 봤다면 벡터가 비슷하게 나오지만, 사내 용어처럼 드문 말은 차이가 남습니다.

**입력 정규화로 미리 맞추기.** 유니코드 정규화(NFC)를 색인과 질의 양쪽에 똑같이 적용합니다. 맥에서 만든 파일명이나 일부 편집기는 한글을 자모로 풀어 쓴 NFD로 저장해서 화면에서는 같아 보여도 바이트가 달라 tokenizer가 전혀 다르게 자릅니다. 파이썬에서는 `unicodedata.normalize("NFC", text)`입니다. 전각 문자(`ＡＢＣ`)와 반각 문자, 여러 종류의 공백 문자도 이 단계에서 맞춥니다.

**맞춤법 교정은 신중하게.** 질문의 띄어쓰기나 맞춤법을 교정기로 고치면 도움이 될 때도 있지만, "결재/결제"처럼 둘 다 맞는 말인데 뜻이 다른 경우를 잘못 바꿀 수 있습니다. 교정 결과를 원래 질문과 함께 검색하고 결과를 합치면 위험이 줄어듭니다.

참고한 문서 (2026년 12월 확인)

- OpenAI, Hello GPT-4o(언어별 token 수 비교 예문): https://openai.com/index/hello-gpt-4o/
- OpenAI 쿡북, How to count tokens with tiktoken(임베딩 모델과 `cl100k_base`): https://developers.openai.com/cookbook/examples/how_to_count_tokens_with_tiktoken
- Elasticsearch nori 플러그인: https://www.elastic.co/docs/reference/elasticsearch/plugins/analysis-nori
- Elasticsearch nori tokenizer(`decompound_mode`, 사용자 사전): https://www.elastic.co/docs/reference/elasticsearch/plugins/analysis-nori-tokenizer
- KURE-v1 모델 카드(바탕 모델, 평가 세트 8개, KoE5): https://huggingface.co/nlpai-lab/KURE-v1
- KoE5 모델 카드: https://huggingface.co/nlpai-lab/KoE5
- BGE-M3 모델 카드(100개 이상 언어, MKQA): https://huggingface.co/BAAI/bge-m3
- MTEB Ko-StrategyQA: https://huggingface.co/datasets/mteb/Ko-StrategyQA
- MTEB AutoRAGRetrieval: https://huggingface.co/datasets/mteb/AutoRAGRetrieval
- MTEB XPQARetrieval(교차 언어 부분): https://huggingface.co/datasets/mteb/XPQARetrieval
- MMTEB 논문: https://arxiv.org/abs/2502.13595

</details>
