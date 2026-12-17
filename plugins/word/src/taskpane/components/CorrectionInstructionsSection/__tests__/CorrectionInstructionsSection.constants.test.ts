import { describe, expect, it } from "vitest";
import { CORRECTION_INSTRUCTIONS_COPY } from "@stylistic/design";

describe("correction instructions copy", () => {
  it("speaks neutral Spanish, without voseo", () => {
    expect(CORRECTION_INSTRUCTIONS_COPY.description).toBe(
      "Reglas que quieres que el corrector vigile en todos tus documentos. " +
        "Por ejemplo: subordinadas demasiado largas, muletillas o adverbios en -mente."
    );
    expect(CORRECTION_INSTRUCTIONS_COPY.placeholder).toBe(
      "Vigila subordinadas demasiado largas, muletillas y adverbios -mente cuando no aporten precisión."
    );
  });
});
