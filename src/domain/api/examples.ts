/** ヘルプの「APIの使い方」に載せる例。`./examples.test.ts` で、スキーマに合っているかを確かめる */
export const API_QUERY_EXAMPLE = "{ cats { id name } }";

export const API_MUTATION_EXAMPLE = `mutation ($catId: ID!, $input: CreateWeightRecordInput!) {
  createWeightRecord(catId: $catId, input: $input) {
    record { id catWeightKg }
  }
}`;

export const API_MUTATION_EXAMPLE_VARIABLES = {
  catId: "<ねこのID>",
  input: {
    inputMethod: "DIRECT",
    catWeightKg: 4.2,
    occurredDate: "2026-12-29",
    occurredTime: "10:00",
  },
};
