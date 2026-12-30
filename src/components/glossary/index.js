// 학습 문서의 <Term> 설명 상자에 쓰는 용어집.
// 분야마다 그 분야 문서가 가르치는 용어를 따로 적고 여기서 합친다. 같은 키가 겹치면 뒤의 것이 이긴다.
import nlp from './nlp';
import dl from './dl';
import ml from './ml';
import inference from './inference';
import evaluation from './eval';
import agent from './agent';
import rag from './rag';
import xNlpA from './extra-nlpA';
import xNlpB from './extra-nlpB';
import xDl from './extra-dl';
import xMl from './extra-ml';
import xInference from './extra-inference';
import xEval from './extra-eval';
import xAgent from './extra-agent';
import xRagA from './extra-ragA';
import xRagB from './extra-ragB';
import infraA from './infra-a';
import infraB from './infra-b';
import infraC from './infra-c';
import infraD from './infra-d';
import infraE from './infra-e';
import infraF from './infra-f';
import infraG from './infra-g';
import infraH from './infra-h';
import infraI from './infra-i';
import infraJ from './infra-j';
import infraK from './infra-k';
import infraL from './infra-l';
import infraM from './infra-m';
import infraN from './infra-n';
import infraO from './infra-o';
import infraP from './infra-p';
import infraQ from './infra-q';
import infraR from './infra-r';
import dockerA from './docker-a';
import dockerB from './docker-b';
import dockerC from './docker-c';
import paper from './paper';
import parquet from './parquet';
import esA from './es-a';
import esB from './es-b';
import esC from './es-c';
import esD from './es-d';
import kafkaA from './kafka-a';
import kafkaB from './kafka-b';
import kafkaC from './kafka-c';
import embA from './emb-a';
import embB from './emb-b';
import embC from './emb-c';
import csDs from './cs-ds';
import csOs from './cs-os';
import csNet from './cs-net';
import csDb from './cs-db';
import csDist from './cs-dist';
import csComp from './cs-comp';

export default {
  ...csDs, ...csOs, ...csNet, ...csDb, ...csDist, ...csComp,
  ...paper, ...parquet, ...infraR,
  ...ml, ...dl, ...nlp, ...inference, ...evaluation, ...agent, ...rag,
  ...xNlpA, ...xNlpB, ...xDl, ...xMl, ...xInference, ...xEval, ...xAgent, ...xRagA, ...xRagB,
  ...infraA, ...infraB, ...infraC, ...infraD,
  ...infraE, ...infraF, ...infraG, ...infraH, ...infraI, ...infraJ, ...infraK, ...infraL, ...infraM, ...infraN, ...infraO, ...infraP, ...infraQ,
  ...dockerA, ...dockerB, ...dockerC,
  ...esA, ...esB, ...esC, ...esD, ...kafkaA, ...kafkaB, ...kafkaC, ...embA, ...embB, ...embC,
};
