(() => {
  var __require = /* @__PURE__ */ ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, {
    get: (a, b) => (typeof require !== "undefined" ? require : a)[b]
  }) : x)(function(x) {
    if (typeof require !== "undefined") return require.apply(this, arguments);
    throw Error('Dynamic require of "' + x + '" is not supported');
  });

  // ../../../Codex work/rp-local/scripts/ui-build/node_modules/@streamparser/json/dist/mjs/utils/utf-8.js
  var charset;
  (function(charset2) {
    charset2[charset2["BACKSPACE"] = 8] = "BACKSPACE";
    charset2[charset2["FORM_FEED"] = 12] = "FORM_FEED";
    charset2[charset2["NEWLINE"] = 10] = "NEWLINE";
    charset2[charset2["CARRIAGE_RETURN"] = 13] = "CARRIAGE_RETURN";
    charset2[charset2["TAB"] = 9] = "TAB";
    charset2[charset2["SPACE"] = 32] = "SPACE";
    charset2[charset2["EXCLAMATION_MARK"] = 33] = "EXCLAMATION_MARK";
    charset2[charset2["QUOTATION_MARK"] = 34] = "QUOTATION_MARK";
    charset2[charset2["NUMBER_SIGN"] = 35] = "NUMBER_SIGN";
    charset2[charset2["DOLLAR_SIGN"] = 36] = "DOLLAR_SIGN";
    charset2[charset2["PERCENT_SIGN"] = 37] = "PERCENT_SIGN";
    charset2[charset2["AMPERSAND"] = 38] = "AMPERSAND";
    charset2[charset2["APOSTROPHE"] = 39] = "APOSTROPHE";
    charset2[charset2["LEFT_PARENTHESIS"] = 40] = "LEFT_PARENTHESIS";
    charset2[charset2["RIGHT_PARENTHESIS"] = 41] = "RIGHT_PARENTHESIS";
    charset2[charset2["ASTERISK"] = 42] = "ASTERISK";
    charset2[charset2["PLUS_SIGN"] = 43] = "PLUS_SIGN";
    charset2[charset2["COMMA"] = 44] = "COMMA";
    charset2[charset2["HYPHEN_MINUS"] = 45] = "HYPHEN_MINUS";
    charset2[charset2["FULL_STOP"] = 46] = "FULL_STOP";
    charset2[charset2["SOLIDUS"] = 47] = "SOLIDUS";
    charset2[charset2["DIGIT_ZERO"] = 48] = "DIGIT_ZERO";
    charset2[charset2["DIGIT_ONE"] = 49] = "DIGIT_ONE";
    charset2[charset2["DIGIT_TWO"] = 50] = "DIGIT_TWO";
    charset2[charset2["DIGIT_THREE"] = 51] = "DIGIT_THREE";
    charset2[charset2["DIGIT_FOUR"] = 52] = "DIGIT_FOUR";
    charset2[charset2["DIGIT_FIVE"] = 53] = "DIGIT_FIVE";
    charset2[charset2["DIGIT_SIX"] = 54] = "DIGIT_SIX";
    charset2[charset2["DIGIT_SEVEN"] = 55] = "DIGIT_SEVEN";
    charset2[charset2["DIGIT_EIGHT"] = 56] = "DIGIT_EIGHT";
    charset2[charset2["DIGIT_NINE"] = 57] = "DIGIT_NINE";
    charset2[charset2["COLON"] = 58] = "COLON";
    charset2[charset2["SEMICOLON"] = 59] = "SEMICOLON";
    charset2[charset2["LESS_THAN_SIGN"] = 60] = "LESS_THAN_SIGN";
    charset2[charset2["EQUALS_SIGN"] = 61] = "EQUALS_SIGN";
    charset2[charset2["GREATER_THAN_SIGN"] = 62] = "GREATER_THAN_SIGN";
    charset2[charset2["QUESTION_MARK"] = 63] = "QUESTION_MARK";
    charset2[charset2["COMMERCIAL_AT"] = 64] = "COMMERCIAL_AT";
    charset2[charset2["LATIN_CAPITAL_LETTER_A"] = 65] = "LATIN_CAPITAL_LETTER_A";
    charset2[charset2["LATIN_CAPITAL_LETTER_B"] = 66] = "LATIN_CAPITAL_LETTER_B";
    charset2[charset2["LATIN_CAPITAL_LETTER_C"] = 67] = "LATIN_CAPITAL_LETTER_C";
    charset2[charset2["LATIN_CAPITAL_LETTER_D"] = 68] = "LATIN_CAPITAL_LETTER_D";
    charset2[charset2["LATIN_CAPITAL_LETTER_E"] = 69] = "LATIN_CAPITAL_LETTER_E";
    charset2[charset2["LATIN_CAPITAL_LETTER_F"] = 70] = "LATIN_CAPITAL_LETTER_F";
    charset2[charset2["LATIN_CAPITAL_LETTER_G"] = 71] = "LATIN_CAPITAL_LETTER_G";
    charset2[charset2["LATIN_CAPITAL_LETTER_H"] = 72] = "LATIN_CAPITAL_LETTER_H";
    charset2[charset2["LATIN_CAPITAL_LETTER_I"] = 73] = "LATIN_CAPITAL_LETTER_I";
    charset2[charset2["LATIN_CAPITAL_LETTER_J"] = 74] = "LATIN_CAPITAL_LETTER_J";
    charset2[charset2["LATIN_CAPITAL_LETTER_K"] = 75] = "LATIN_CAPITAL_LETTER_K";
    charset2[charset2["LATIN_CAPITAL_LETTER_L"] = 76] = "LATIN_CAPITAL_LETTER_L";
    charset2[charset2["LATIN_CAPITAL_LETTER_M"] = 77] = "LATIN_CAPITAL_LETTER_M";
    charset2[charset2["LATIN_CAPITAL_LETTER_N"] = 78] = "LATIN_CAPITAL_LETTER_N";
    charset2[charset2["LATIN_CAPITAL_LETTER_O"] = 79] = "LATIN_CAPITAL_LETTER_O";
    charset2[charset2["LATIN_CAPITAL_LETTER_P"] = 80] = "LATIN_CAPITAL_LETTER_P";
    charset2[charset2["LATIN_CAPITAL_LETTER_Q"] = 81] = "LATIN_CAPITAL_LETTER_Q";
    charset2[charset2["LATIN_CAPITAL_LETTER_R"] = 82] = "LATIN_CAPITAL_LETTER_R";
    charset2[charset2["LATIN_CAPITAL_LETTER_S"] = 83] = "LATIN_CAPITAL_LETTER_S";
    charset2[charset2["LATIN_CAPITAL_LETTER_T"] = 84] = "LATIN_CAPITAL_LETTER_T";
    charset2[charset2["LATIN_CAPITAL_LETTER_U"] = 85] = "LATIN_CAPITAL_LETTER_U";
    charset2[charset2["LATIN_CAPITAL_LETTER_V"] = 86] = "LATIN_CAPITAL_LETTER_V";
    charset2[charset2["LATIN_CAPITAL_LETTER_W"] = 87] = "LATIN_CAPITAL_LETTER_W";
    charset2[charset2["LATIN_CAPITAL_LETTER_X"] = 88] = "LATIN_CAPITAL_LETTER_X";
    charset2[charset2["LATIN_CAPITAL_LETTER_Y"] = 89] = "LATIN_CAPITAL_LETTER_Y";
    charset2[charset2["LATIN_CAPITAL_LETTER_Z"] = 90] = "LATIN_CAPITAL_LETTER_Z";
    charset2[charset2["LEFT_SQUARE_BRACKET"] = 91] = "LEFT_SQUARE_BRACKET";
    charset2[charset2["REVERSE_SOLIDUS"] = 92] = "REVERSE_SOLIDUS";
    charset2[charset2["RIGHT_SQUARE_BRACKET"] = 93] = "RIGHT_SQUARE_BRACKET";
    charset2[charset2["CIRCUMFLEX_ACCENT"] = 94] = "CIRCUMFLEX_ACCENT";
    charset2[charset2["LOW_LINE"] = 95] = "LOW_LINE";
    charset2[charset2["GRAVE_ACCENT"] = 96] = "GRAVE_ACCENT";
    charset2[charset2["LATIN_SMALL_LETTER_A"] = 97] = "LATIN_SMALL_LETTER_A";
    charset2[charset2["LATIN_SMALL_LETTER_B"] = 98] = "LATIN_SMALL_LETTER_B";
    charset2[charset2["LATIN_SMALL_LETTER_C"] = 99] = "LATIN_SMALL_LETTER_C";
    charset2[charset2["LATIN_SMALL_LETTER_D"] = 100] = "LATIN_SMALL_LETTER_D";
    charset2[charset2["LATIN_SMALL_LETTER_E"] = 101] = "LATIN_SMALL_LETTER_E";
    charset2[charset2["LATIN_SMALL_LETTER_F"] = 102] = "LATIN_SMALL_LETTER_F";
    charset2[charset2["LATIN_SMALL_LETTER_G"] = 103] = "LATIN_SMALL_LETTER_G";
    charset2[charset2["LATIN_SMALL_LETTER_H"] = 104] = "LATIN_SMALL_LETTER_H";
    charset2[charset2["LATIN_SMALL_LETTER_I"] = 105] = "LATIN_SMALL_LETTER_I";
    charset2[charset2["LATIN_SMALL_LETTER_J"] = 106] = "LATIN_SMALL_LETTER_J";
    charset2[charset2["LATIN_SMALL_LETTER_K"] = 107] = "LATIN_SMALL_LETTER_K";
    charset2[charset2["LATIN_SMALL_LETTER_L"] = 108] = "LATIN_SMALL_LETTER_L";
    charset2[charset2["LATIN_SMALL_LETTER_M"] = 109] = "LATIN_SMALL_LETTER_M";
    charset2[charset2["LATIN_SMALL_LETTER_N"] = 110] = "LATIN_SMALL_LETTER_N";
    charset2[charset2["LATIN_SMALL_LETTER_O"] = 111] = "LATIN_SMALL_LETTER_O";
    charset2[charset2["LATIN_SMALL_LETTER_P"] = 112] = "LATIN_SMALL_LETTER_P";
    charset2[charset2["LATIN_SMALL_LETTER_Q"] = 113] = "LATIN_SMALL_LETTER_Q";
    charset2[charset2["LATIN_SMALL_LETTER_R"] = 114] = "LATIN_SMALL_LETTER_R";
    charset2[charset2["LATIN_SMALL_LETTER_S"] = 115] = "LATIN_SMALL_LETTER_S";
    charset2[charset2["LATIN_SMALL_LETTER_T"] = 116] = "LATIN_SMALL_LETTER_T";
    charset2[charset2["LATIN_SMALL_LETTER_U"] = 117] = "LATIN_SMALL_LETTER_U";
    charset2[charset2["LATIN_SMALL_LETTER_V"] = 118] = "LATIN_SMALL_LETTER_V";
    charset2[charset2["LATIN_SMALL_LETTER_W"] = 119] = "LATIN_SMALL_LETTER_W";
    charset2[charset2["LATIN_SMALL_LETTER_X"] = 120] = "LATIN_SMALL_LETTER_X";
    charset2[charset2["LATIN_SMALL_LETTER_Y"] = 121] = "LATIN_SMALL_LETTER_Y";
    charset2[charset2["LATIN_SMALL_LETTER_Z"] = 122] = "LATIN_SMALL_LETTER_Z";
    charset2[charset2["LEFT_CURLY_BRACKET"] = 123] = "LEFT_CURLY_BRACKET";
    charset2[charset2["VERTICAL_LINE"] = 124] = "VERTICAL_LINE";
    charset2[charset2["RIGHT_CURLY_BRACKET"] = 125] = "RIGHT_CURLY_BRACKET";
    charset2[charset2["TILDE"] = 126] = "TILDE";
  })(charset || (charset = {}));
  var escapedSequences = {
    [charset.QUOTATION_MARK]: charset.QUOTATION_MARK,
    [charset.REVERSE_SOLIDUS]: charset.REVERSE_SOLIDUS,
    [charset.SOLIDUS]: charset.SOLIDUS,
    [charset.LATIN_SMALL_LETTER_B]: charset.BACKSPACE,
    [charset.LATIN_SMALL_LETTER_F]: charset.FORM_FEED,
    [charset.LATIN_SMALL_LETTER_N]: charset.NEWLINE,
    [charset.LATIN_SMALL_LETTER_R]: charset.CARRIAGE_RETURN,
    [charset.LATIN_SMALL_LETTER_T]: charset.TAB
  };

  // ../../../Codex work/rp-local/scripts/ui-build/node_modules/@streamparser/json/dist/mjs/utils/bufferedString.js
  var NonBufferedString = class {
    constructor() {
      this.decoder = new TextDecoder("utf-8");
      this.strings = [];
      this.byteLength = 0;
    }
    appendChar(char) {
      this.strings.push(String.fromCharCode(char));
      this.byteLength += 1;
    }
    appendBuf(buf, start = 0, end = buf.length) {
      this.strings.push(this.decoder.decode(buf.subarray(start, end)));
      this.byteLength += end - start;
    }
    reset() {
      this.strings = [];
      this.byteLength = 0;
    }
    toString() {
      return this.strings.join("");
    }
  };
  var BufferedString = class {
    constructor(bufferSize) {
      this.decoder = new TextDecoder("utf-8");
      this.bufferOffset = 0;
      this.string = "";
      this.byteLength = 0;
      this.buffer = new Uint8Array(bufferSize);
    }
    appendChar(char) {
      if (this.bufferOffset >= this.buffer.length)
        this.flushStringBuffer();
      this.buffer[this.bufferOffset++] = char;
      this.byteLength += 1;
    }
    appendBuf(buf, start = 0, end = buf.length) {
      const size = end - start;
      if (this.bufferOffset + size > this.buffer.length)
        this.flushStringBuffer();
      this.buffer.set(buf.subarray(start, end), this.bufferOffset);
      this.bufferOffset += size;
      this.byteLength += size;
    }
    flushStringBuffer() {
      this.string += this.decoder.decode(this.buffer.subarray(0, this.bufferOffset));
      this.bufferOffset = 0;
    }
    reset() {
      this.string = "";
      this.bufferOffset = 0;
      this.byteLength = 0;
    }
    toString() {
      this.flushStringBuffer();
      return this.string;
    }
  };

  // ../../../Codex work/rp-local/scripts/ui-build/node_modules/@streamparser/json/dist/mjs/utils/types/tokenType.js
  var TokenType;
  (function(TokenType2) {
    TokenType2[TokenType2["LEFT_BRACE"] = 0] = "LEFT_BRACE";
    TokenType2[TokenType2["RIGHT_BRACE"] = 1] = "RIGHT_BRACE";
    TokenType2[TokenType2["LEFT_BRACKET"] = 2] = "LEFT_BRACKET";
    TokenType2[TokenType2["RIGHT_BRACKET"] = 3] = "RIGHT_BRACKET";
    TokenType2[TokenType2["COLON"] = 4] = "COLON";
    TokenType2[TokenType2["COMMA"] = 5] = "COMMA";
    TokenType2[TokenType2["TRUE"] = 6] = "TRUE";
    TokenType2[TokenType2["FALSE"] = 7] = "FALSE";
    TokenType2[TokenType2["NULL"] = 8] = "NULL";
    TokenType2[TokenType2["STRING"] = 9] = "STRING";
    TokenType2[TokenType2["NUMBER"] = 10] = "NUMBER";
    TokenType2[TokenType2["SEPARATOR"] = 11] = "SEPARATOR";
  })(TokenType || (TokenType = {}));
  var tokenType_default = TokenType;

  // ../../../Codex work/rp-local/scripts/ui-build/node_modules/@streamparser/json/dist/mjs/tokenizer.js
  var TokenizerStates;
  (function(TokenizerStates2) {
    TokenizerStates2[TokenizerStates2["START"] = 0] = "START";
    TokenizerStates2[TokenizerStates2["ENDED"] = 1] = "ENDED";
    TokenizerStates2[TokenizerStates2["ERROR"] = 2] = "ERROR";
    TokenizerStates2[TokenizerStates2["TRUE1"] = 3] = "TRUE1";
    TokenizerStates2[TokenizerStates2["TRUE2"] = 4] = "TRUE2";
    TokenizerStates2[TokenizerStates2["TRUE3"] = 5] = "TRUE3";
    TokenizerStates2[TokenizerStates2["FALSE1"] = 6] = "FALSE1";
    TokenizerStates2[TokenizerStates2["FALSE2"] = 7] = "FALSE2";
    TokenizerStates2[TokenizerStates2["FALSE3"] = 8] = "FALSE3";
    TokenizerStates2[TokenizerStates2["FALSE4"] = 9] = "FALSE4";
    TokenizerStates2[TokenizerStates2["NULL1"] = 10] = "NULL1";
    TokenizerStates2[TokenizerStates2["NULL2"] = 11] = "NULL2";
    TokenizerStates2[TokenizerStates2["NULL3"] = 12] = "NULL3";
    TokenizerStates2[TokenizerStates2["STRING_DEFAULT"] = 13] = "STRING_DEFAULT";
    TokenizerStates2[TokenizerStates2["STRING_AFTER_BACKSLASH"] = 14] = "STRING_AFTER_BACKSLASH";
    TokenizerStates2[TokenizerStates2["STRING_UNICODE_DIGIT_1"] = 15] = "STRING_UNICODE_DIGIT_1";
    TokenizerStates2[TokenizerStates2["STRING_UNICODE_DIGIT_2"] = 16] = "STRING_UNICODE_DIGIT_2";
    TokenizerStates2[TokenizerStates2["STRING_UNICODE_DIGIT_3"] = 17] = "STRING_UNICODE_DIGIT_3";
    TokenizerStates2[TokenizerStates2["STRING_UNICODE_DIGIT_4"] = 18] = "STRING_UNICODE_DIGIT_4";
    TokenizerStates2[TokenizerStates2["STRING_INCOMPLETE_CHAR"] = 19] = "STRING_INCOMPLETE_CHAR";
    TokenizerStates2[TokenizerStates2["NUMBER_AFTER_INITIAL_MINUS"] = 20] = "NUMBER_AFTER_INITIAL_MINUS";
    TokenizerStates2[TokenizerStates2["NUMBER_AFTER_INITIAL_ZERO"] = 21] = "NUMBER_AFTER_INITIAL_ZERO";
    TokenizerStates2[TokenizerStates2["NUMBER_AFTER_INITIAL_NON_ZERO"] = 22] = "NUMBER_AFTER_INITIAL_NON_ZERO";
    TokenizerStates2[TokenizerStates2["NUMBER_AFTER_FULL_STOP"] = 23] = "NUMBER_AFTER_FULL_STOP";
    TokenizerStates2[TokenizerStates2["NUMBER_AFTER_DECIMAL"] = 24] = "NUMBER_AFTER_DECIMAL";
    TokenizerStates2[TokenizerStates2["NUMBER_AFTER_E"] = 25] = "NUMBER_AFTER_E";
    TokenizerStates2[TokenizerStates2["NUMBER_AFTER_E_AND_SIGN"] = 26] = "NUMBER_AFTER_E_AND_SIGN";
    TokenizerStates2[TokenizerStates2["NUMBER_AFTER_E_AND_DIGIT"] = 27] = "NUMBER_AFTER_E_AND_DIGIT";
    TokenizerStates2[TokenizerStates2["SEPARATOR"] = 28] = "SEPARATOR";
    TokenizerStates2[TokenizerStates2["BOM_OR_START"] = 29] = "BOM_OR_START";
    TokenizerStates2[TokenizerStates2["BOM"] = 30] = "BOM";
  })(TokenizerStates || (TokenizerStates = {}));
  function TokenizerStateToString(tokenizerState) {
    return [
      "START",
      "ENDED",
      "ERROR",
      "TRUE1",
      "TRUE2",
      "TRUE3",
      "FALSE1",
      "FALSE2",
      "FALSE3",
      "FALSE4",
      "NULL1",
      "NULL2",
      "NULL3",
      "STRING_DEFAULT",
      "STRING_AFTER_BACKSLASH",
      "STRING_UNICODE_DIGIT_1",
      "STRING_UNICODE_DIGIT_2",
      "STRING_UNICODE_DIGIT_3",
      "STRING_UNICODE_DIGIT_4",
      "STRING_INCOMPLETE_CHAR",
      "NUMBER_AFTER_INITIAL_MINUS",
      "NUMBER_AFTER_INITIAL_ZERO",
      "NUMBER_AFTER_INITIAL_NON_ZERO",
      "NUMBER_AFTER_FULL_STOP",
      "NUMBER_AFTER_DECIMAL",
      "NUMBER_AFTER_E",
      "NUMBER_AFTER_E_AND_SIGN",
      "NUMBER_AFTER_E_AND_DIGIT",
      "SEPARATOR",
      "BOM_OR_START",
      "BOM"
    ][tokenizerState];
  }
  var defaultOpts = {
    stringBufferSize: 0,
    numberBufferSize: 0,
    separator: void 0,
    emitPartialTokens: false
  };
  var TokenizerError = class _TokenizerError extends Error {
    constructor(message) {
      super(message);
      Object.setPrototypeOf(this, _TokenizerError.prototype);
    }
  };
  var Tokenizer = class {
    constructor(opts) {
      this.state = TokenizerStates.BOM_OR_START;
      this.bomIndex = 0;
      this.separatorIndex = 0;
      this.escapedCharsByteLength = 0;
      this.bytes_remaining = 0;
      this.bytes_in_sequence = 0;
      this.char_split_buffer = new Uint8Array(4);
      this.encoder = new TextEncoder();
      this.offset = -1;
      opts = Object.assign(Object.assign({}, defaultOpts), opts);
      this.emitPartialTokens = opts.emitPartialTokens === true;
      this.bufferedString = opts.stringBufferSize && opts.stringBufferSize > 4 ? new BufferedString(opts.stringBufferSize) : new NonBufferedString();
      this.bufferedNumber = opts.numberBufferSize && opts.numberBufferSize > 0 ? new BufferedString(opts.numberBufferSize) : new NonBufferedString();
      this.separator = opts.separator;
      this.separatorBytes = opts.separator ? this.encoder.encode(opts.separator) : void 0;
    }
    get isEnded() {
      return this.state === TokenizerStates.ENDED;
    }
    write(input) {
      try {
        let buffer;
        if (input instanceof Uint8Array) {
          buffer = input;
        } else if (typeof input === "string") {
          buffer = this.encoder.encode(input);
        } else if (Array.isArray(input)) {
          buffer = Uint8Array.from(input);
        } else if (ArrayBuffer.isView(input)) {
          buffer = new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
        } else {
          throw new TypeError("Unexpected type. The `write` function only accepts Arrays, TypedArrays and Strings.");
        }
        for (let i = 0; i < buffer.length; i += 1) {
          const n = buffer[i];
          switch (this.state) {
            // @ts-expect-error fall through case
            case TokenizerStates.BOM_OR_START:
              if (input instanceof Uint8Array && n === 239) {
                this.bom = [239, 187, 191];
                this.bomIndex += 1;
                this.state = TokenizerStates.BOM;
                continue;
              }
              if (input instanceof Uint16Array) {
                if (n === 254) {
                  this.bom = [254, 255];
                  this.bomIndex += 1;
                  this.state = TokenizerStates.BOM;
                  continue;
                }
                if (n === 255) {
                  this.bom = [255, 254];
                  this.bomIndex += 1;
                  this.state = TokenizerStates.BOM;
                  continue;
                }
              }
              if (input instanceof Uint32Array) {
                if (n === 0) {
                  this.bom = [0, 0, 254, 255];
                  this.bomIndex += 1;
                  this.state = TokenizerStates.BOM;
                  continue;
                }
                if (n === 255) {
                  this.bom = [255, 254, 0, 0];
                  this.bomIndex += 1;
                  this.state = TokenizerStates.BOM;
                  continue;
                }
              }
            // eslint-disable-next-line no-fallthrough
            case TokenizerStates.START:
              this.offset += 1;
              if (this.separatorBytes && n === this.separatorBytes[0]) {
                if (this.separatorBytes.length === 1) {
                  this.state = TokenizerStates.START;
                  this.onToken({
                    token: tokenType_default.SEPARATOR,
                    value: this.separator,
                    offset: this.offset + this.separatorBytes.length - 1
                  });
                  continue;
                }
                this.state = TokenizerStates.SEPARATOR;
                continue;
              }
              if (n === charset.SPACE || n === charset.NEWLINE || n === charset.CARRIAGE_RETURN || n === charset.TAB) {
                continue;
              }
              if (n === charset.LEFT_CURLY_BRACKET) {
                this.onToken({
                  token: tokenType_default.LEFT_BRACE,
                  value: "{",
                  offset: this.offset
                });
                continue;
              }
              if (n === charset.RIGHT_CURLY_BRACKET) {
                this.onToken({
                  token: tokenType_default.RIGHT_BRACE,
                  value: "}",
                  offset: this.offset
                });
                continue;
              }
              if (n === charset.LEFT_SQUARE_BRACKET) {
                this.onToken({
                  token: tokenType_default.LEFT_BRACKET,
                  value: "[",
                  offset: this.offset
                });
                continue;
              }
              if (n === charset.RIGHT_SQUARE_BRACKET) {
                this.onToken({
                  token: tokenType_default.RIGHT_BRACKET,
                  value: "]",
                  offset: this.offset
                });
                continue;
              }
              if (n === charset.COLON) {
                this.onToken({
                  token: tokenType_default.COLON,
                  value: ":",
                  offset: this.offset
                });
                continue;
              }
              if (n === charset.COMMA) {
                this.onToken({
                  token: tokenType_default.COMMA,
                  value: ",",
                  offset: this.offset
                });
                continue;
              }
              if (n === charset.LATIN_SMALL_LETTER_T) {
                this.state = TokenizerStates.TRUE1;
                continue;
              }
              if (n === charset.LATIN_SMALL_LETTER_F) {
                this.state = TokenizerStates.FALSE1;
                continue;
              }
              if (n === charset.LATIN_SMALL_LETTER_N) {
                this.state = TokenizerStates.NULL1;
                continue;
              }
              if (n === charset.QUOTATION_MARK) {
                this.bufferedString.reset();
                this.escapedCharsByteLength = 0;
                this.state = TokenizerStates.STRING_DEFAULT;
                continue;
              }
              if (n >= charset.DIGIT_ONE && n <= charset.DIGIT_NINE) {
                this.bufferedNumber.reset();
                this.bufferedNumber.appendChar(n);
                this.state = TokenizerStates.NUMBER_AFTER_INITIAL_NON_ZERO;
                continue;
              }
              if (n === charset.DIGIT_ZERO) {
                this.bufferedNumber.reset();
                this.bufferedNumber.appendChar(n);
                this.state = TokenizerStates.NUMBER_AFTER_INITIAL_ZERO;
                continue;
              }
              if (n === charset.HYPHEN_MINUS) {
                this.bufferedNumber.reset();
                this.bufferedNumber.appendChar(n);
                this.state = TokenizerStates.NUMBER_AFTER_INITIAL_MINUS;
                continue;
              }
              break;
            // STRING
            case TokenizerStates.STRING_DEFAULT:
              if (n === charset.QUOTATION_MARK) {
                const string = this.bufferedString.toString();
                this.state = TokenizerStates.START;
                this.onToken({
                  token: tokenType_default.STRING,
                  value: string,
                  offset: this.offset
                });
                this.offset += this.escapedCharsByteLength + this.bufferedString.byteLength + 1;
                continue;
              }
              if (n === charset.REVERSE_SOLIDUS) {
                this.state = TokenizerStates.STRING_AFTER_BACKSLASH;
                continue;
              }
              if (n >= 128) {
                if (n >= 194 && n <= 223) {
                  this.bytes_in_sequence = 2;
                } else if (n <= 239) {
                  this.bytes_in_sequence = 3;
                } else {
                  this.bytes_in_sequence = 4;
                }
                if (this.bytes_in_sequence <= buffer.length - i) {
                  this.bufferedString.appendBuf(buffer, i, i + this.bytes_in_sequence);
                  i += this.bytes_in_sequence - 1;
                  continue;
                }
                this.bytes_remaining = i + this.bytes_in_sequence - buffer.length;
                this.char_split_buffer.set(buffer.subarray(i));
                i = buffer.length - 1;
                this.state = TokenizerStates.STRING_INCOMPLETE_CHAR;
                continue;
              }
              if (n >= charset.SPACE) {
                this.bufferedString.appendChar(n);
                continue;
              }
              break;
            case TokenizerStates.STRING_INCOMPLETE_CHAR:
              this.char_split_buffer.set(buffer.subarray(i, i + this.bytes_remaining), this.bytes_in_sequence - this.bytes_remaining);
              this.bufferedString.appendBuf(this.char_split_buffer, 0, this.bytes_in_sequence);
              i = this.bytes_remaining - 1;
              this.state = TokenizerStates.STRING_DEFAULT;
              continue;
            case TokenizerStates.STRING_AFTER_BACKSLASH:
              const controlChar = escapedSequences[n];
              if (controlChar) {
                this.bufferedString.appendChar(controlChar);
                this.escapedCharsByteLength += 1;
                this.state = TokenizerStates.STRING_DEFAULT;
                continue;
              }
              if (n === charset.LATIN_SMALL_LETTER_U) {
                this.unicode = "";
                this.state = TokenizerStates.STRING_UNICODE_DIGIT_1;
                continue;
              }
              break;
            case TokenizerStates.STRING_UNICODE_DIGIT_1:
            case TokenizerStates.STRING_UNICODE_DIGIT_2:
            case TokenizerStates.STRING_UNICODE_DIGIT_3:
              if (n >= charset.DIGIT_ZERO && n <= charset.DIGIT_NINE || n >= charset.LATIN_CAPITAL_LETTER_A && n <= charset.LATIN_CAPITAL_LETTER_F || n >= charset.LATIN_SMALL_LETTER_A && n <= charset.LATIN_SMALL_LETTER_F) {
                this.unicode += String.fromCharCode(n);
                this.state += 1;
                continue;
              }
              break;
            case TokenizerStates.STRING_UNICODE_DIGIT_4:
              if (n >= charset.DIGIT_ZERO && n <= charset.DIGIT_NINE || n >= charset.LATIN_CAPITAL_LETTER_A && n <= charset.LATIN_CAPITAL_LETTER_F || n >= charset.LATIN_SMALL_LETTER_A && n <= charset.LATIN_SMALL_LETTER_F) {
                const intVal = parseInt(this.unicode + String.fromCharCode(n), 16);
                let unicodeString;
                if (this.highSurrogate === void 0) {
                  if (intVal >= 55296 && intVal <= 56319) {
                    this.highSurrogate = intVal;
                    this.state = TokenizerStates.STRING_DEFAULT;
                    continue;
                  } else {
                    unicodeString = String.fromCharCode(intVal);
                  }
                } else {
                  if (intVal >= 56320 && intVal <= 57343) {
                    unicodeString = String.fromCharCode(this.highSurrogate, intVal);
                  } else {
                    unicodeString = String.fromCharCode(this.highSurrogate);
                  }
                  this.highSurrogate = void 0;
                }
                const unicodeBuffer = this.encoder.encode(unicodeString);
                this.bufferedString.appendBuf(unicodeBuffer);
                this.escapedCharsByteLength += 6 - unicodeBuffer.byteLength;
                this.state = TokenizerStates.STRING_DEFAULT;
                continue;
              }
              break;
            // Number
            case TokenizerStates.NUMBER_AFTER_INITIAL_MINUS:
              if (n === charset.DIGIT_ZERO) {
                this.bufferedNumber.appendChar(n);
                this.state = TokenizerStates.NUMBER_AFTER_INITIAL_ZERO;
                continue;
              }
              if (n >= charset.DIGIT_ONE && n <= charset.DIGIT_NINE) {
                this.bufferedNumber.appendChar(n);
                this.state = TokenizerStates.NUMBER_AFTER_INITIAL_NON_ZERO;
                continue;
              }
              break;
            case TokenizerStates.NUMBER_AFTER_INITIAL_ZERO:
              if (n === charset.FULL_STOP) {
                this.bufferedNumber.appendChar(n);
                this.state = TokenizerStates.NUMBER_AFTER_FULL_STOP;
                continue;
              }
              if (n === charset.LATIN_SMALL_LETTER_E || n === charset.LATIN_CAPITAL_LETTER_E) {
                this.bufferedNumber.appendChar(n);
                this.state = TokenizerStates.NUMBER_AFTER_E;
                continue;
              }
              i -= 1;
              this.state = TokenizerStates.START;
              this.emitNumber();
              continue;
            case TokenizerStates.NUMBER_AFTER_INITIAL_NON_ZERO:
              if (n >= charset.DIGIT_ZERO && n <= charset.DIGIT_NINE) {
                this.bufferedNumber.appendChar(n);
                continue;
              }
              if (n === charset.FULL_STOP) {
                this.bufferedNumber.appendChar(n);
                this.state = TokenizerStates.NUMBER_AFTER_FULL_STOP;
                continue;
              }
              if (n === charset.LATIN_SMALL_LETTER_E || n === charset.LATIN_CAPITAL_LETTER_E) {
                this.bufferedNumber.appendChar(n);
                this.state = TokenizerStates.NUMBER_AFTER_E;
                continue;
              }
              i -= 1;
              this.state = TokenizerStates.START;
              this.emitNumber();
              continue;
            case TokenizerStates.NUMBER_AFTER_FULL_STOP:
              if (n >= charset.DIGIT_ZERO && n <= charset.DIGIT_NINE) {
                this.bufferedNumber.appendChar(n);
                this.state = TokenizerStates.NUMBER_AFTER_DECIMAL;
                continue;
              }
              break;
            case TokenizerStates.NUMBER_AFTER_DECIMAL:
              if (n >= charset.DIGIT_ZERO && n <= charset.DIGIT_NINE) {
                this.bufferedNumber.appendChar(n);
                continue;
              }
              if (n === charset.LATIN_SMALL_LETTER_E || n === charset.LATIN_CAPITAL_LETTER_E) {
                this.bufferedNumber.appendChar(n);
                this.state = TokenizerStates.NUMBER_AFTER_E;
                continue;
              }
              i -= 1;
              this.state = TokenizerStates.START;
              this.emitNumber();
              continue;
            // @ts-expect-error fall through case
            case TokenizerStates.NUMBER_AFTER_E:
              if (n === charset.PLUS_SIGN || n === charset.HYPHEN_MINUS) {
                this.bufferedNumber.appendChar(n);
                this.state = TokenizerStates.NUMBER_AFTER_E_AND_SIGN;
                continue;
              }
            // eslint-disable-next-line no-fallthrough
            case TokenizerStates.NUMBER_AFTER_E_AND_SIGN:
              if (n >= charset.DIGIT_ZERO && n <= charset.DIGIT_NINE) {
                this.bufferedNumber.appendChar(n);
                this.state = TokenizerStates.NUMBER_AFTER_E_AND_DIGIT;
                continue;
              }
              break;
            case TokenizerStates.NUMBER_AFTER_E_AND_DIGIT:
              if (n >= charset.DIGIT_ZERO && n <= charset.DIGIT_NINE) {
                this.bufferedNumber.appendChar(n);
                continue;
              }
              i -= 1;
              this.state = TokenizerStates.START;
              this.emitNumber();
              continue;
            // TRUE
            case TokenizerStates.TRUE1:
              if (n === charset.LATIN_SMALL_LETTER_R) {
                this.state = TokenizerStates.TRUE2;
                continue;
              }
              break;
            case TokenizerStates.TRUE2:
              if (n === charset.LATIN_SMALL_LETTER_U) {
                this.state = TokenizerStates.TRUE3;
                continue;
              }
              break;
            case TokenizerStates.TRUE3:
              if (n === charset.LATIN_SMALL_LETTER_E) {
                this.state = TokenizerStates.START;
                this.onToken({
                  token: tokenType_default.TRUE,
                  value: true,
                  offset: this.offset
                });
                this.offset += 3;
                continue;
              }
              break;
            // FALSE
            case TokenizerStates.FALSE1:
              if (n === charset.LATIN_SMALL_LETTER_A) {
                this.state = TokenizerStates.FALSE2;
                continue;
              }
              break;
            case TokenizerStates.FALSE2:
              if (n === charset.LATIN_SMALL_LETTER_L) {
                this.state = TokenizerStates.FALSE3;
                continue;
              }
              break;
            case TokenizerStates.FALSE3:
              if (n === charset.LATIN_SMALL_LETTER_S) {
                this.state = TokenizerStates.FALSE4;
                continue;
              }
              break;
            case TokenizerStates.FALSE4:
              if (n === charset.LATIN_SMALL_LETTER_E) {
                this.state = TokenizerStates.START;
                this.onToken({
                  token: tokenType_default.FALSE,
                  value: false,
                  offset: this.offset
                });
                this.offset += 4;
                continue;
              }
              break;
            // NULL
            case TokenizerStates.NULL1:
              if (n === charset.LATIN_SMALL_LETTER_U) {
                this.state = TokenizerStates.NULL2;
                continue;
              }
              break;
            case TokenizerStates.NULL2:
              if (n === charset.LATIN_SMALL_LETTER_L) {
                this.state = TokenizerStates.NULL3;
                continue;
              }
              break;
            case TokenizerStates.NULL3:
              if (n === charset.LATIN_SMALL_LETTER_L) {
                this.state = TokenizerStates.START;
                this.onToken({
                  token: tokenType_default.NULL,
                  value: null,
                  offset: this.offset
                });
                this.offset += 3;
                continue;
              }
              break;
            case TokenizerStates.SEPARATOR:
              this.separatorIndex += 1;
              if (!this.separatorBytes || n !== this.separatorBytes[this.separatorIndex]) {
                break;
              }
              if (this.separatorIndex === this.separatorBytes.length - 1) {
                this.state = TokenizerStates.START;
                this.onToken({
                  token: tokenType_default.SEPARATOR,
                  value: this.separator,
                  offset: this.offset + this.separatorIndex
                });
                this.separatorIndex = 0;
              }
              continue;
            // BOM support
            case TokenizerStates.BOM:
              if (n === this.bom[this.bomIndex]) {
                if (this.bomIndex === this.bom.length - 1) {
                  this.state = TokenizerStates.START;
                  this.bom = void 0;
                  this.bomIndex = 0;
                  continue;
                }
                this.bomIndex += 1;
                continue;
              }
              break;
            case TokenizerStates.ENDED:
              if (n === charset.SPACE || n === charset.NEWLINE || n === charset.CARRIAGE_RETURN || n === charset.TAB) {
                continue;
              }
          }
          throw new TokenizerError(`Unexpected "${String.fromCharCode(n)}" at position "${i}" in state ${TokenizerStateToString(this.state)}`);
        }
        if (this.emitPartialTokens) {
          switch (this.state) {
            case TokenizerStates.TRUE1:
            case TokenizerStates.TRUE2:
            case TokenizerStates.TRUE3:
              this.onToken({
                token: tokenType_default.TRUE,
                value: true,
                offset: this.offset,
                partial: true
              });
              break;
            case TokenizerStates.FALSE1:
            case TokenizerStates.FALSE2:
            case TokenizerStates.FALSE3:
            case TokenizerStates.FALSE4:
              this.onToken({
                token: tokenType_default.FALSE,
                value: false,
                offset: this.offset,
                partial: true
              });
              break;
            case TokenizerStates.NULL1:
            case TokenizerStates.NULL2:
            case TokenizerStates.NULL3:
              this.onToken({
                token: tokenType_default.NULL,
                value: null,
                offset: this.offset,
                partial: true
              });
              break;
            case TokenizerStates.STRING_DEFAULT: {
              const string = this.bufferedString.toString();
              this.onToken({
                token: tokenType_default.STRING,
                value: string,
                offset: this.offset,
                partial: true
              });
              break;
            }
            case TokenizerStates.NUMBER_AFTER_INITIAL_ZERO:
            case TokenizerStates.NUMBER_AFTER_INITIAL_NON_ZERO:
            case TokenizerStates.NUMBER_AFTER_DECIMAL:
            case TokenizerStates.NUMBER_AFTER_E_AND_DIGIT:
              try {
                this.onToken({
                  token: tokenType_default.NUMBER,
                  value: this.parseNumber(this.bufferedNumber.toString()),
                  offset: this.offset,
                  partial: true
                });
              } catch (_a) {
              }
          }
        }
      } catch (err) {
        this.error(err);
      }
    }
    emitNumber() {
      this.onToken({
        token: tokenType_default.NUMBER,
        value: this.parseNumber(this.bufferedNumber.toString()),
        offset: this.offset
      });
      this.offset += this.bufferedNumber.byteLength - 1;
    }
    parseNumber(numberStr) {
      return Number(numberStr);
    }
    error(err) {
      if (this.state !== TokenizerStates.ENDED) {
        this.state = TokenizerStates.ERROR;
      }
      this.onError(err);
    }
    end() {
      switch (this.state) {
        case TokenizerStates.NUMBER_AFTER_INITIAL_ZERO:
        case TokenizerStates.NUMBER_AFTER_INITIAL_NON_ZERO:
        case TokenizerStates.NUMBER_AFTER_DECIMAL:
        case TokenizerStates.NUMBER_AFTER_E_AND_DIGIT:
          this.state = TokenizerStates.ENDED;
          this.emitNumber();
          this.onEnd();
          break;
        case TokenizerStates.BOM_OR_START:
        case TokenizerStates.START:
        case TokenizerStates.ERROR:
        case TokenizerStates.SEPARATOR:
          this.state = TokenizerStates.ENDED;
          this.onEnd();
          break;
        default:
          this.error(new TokenizerError(`Tokenizer ended in the middle of a token (state: ${TokenizerStateToString(this.state)}). Either not all the data was received or the data was invalid.`));
      }
    }
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    onToken(parsedToken) {
      throw new TokenizerError(`Can't emit tokens before the "onToken" callback has been set up.`);
    }
    onError(err) {
      throw err;
    }
    onEnd() {
    }
  };

  // ../../../Codex work/rp-local/scripts/ui-build/node_modules/@streamparser/json/dist/mjs/utils/types/stackElement.js
  var TokenParserMode;
  (function(TokenParserMode2) {
    TokenParserMode2[TokenParserMode2["OBJECT"] = 0] = "OBJECT";
    TokenParserMode2[TokenParserMode2["ARRAY"] = 1] = "ARRAY";
  })(TokenParserMode || (TokenParserMode = {}));

  // ../../../Codex work/rp-local/scripts/ui-build/node_modules/@streamparser/json/dist/mjs/tokenparser.js
  var TokenParserState;
  (function(TokenParserState2) {
    TokenParserState2[TokenParserState2["VALUE"] = 0] = "VALUE";
    TokenParserState2[TokenParserState2["KEY"] = 1] = "KEY";
    TokenParserState2[TokenParserState2["COLON"] = 2] = "COLON";
    TokenParserState2[TokenParserState2["COMMA"] = 3] = "COMMA";
    TokenParserState2[TokenParserState2["ENDED"] = 4] = "ENDED";
    TokenParserState2[TokenParserState2["ERROR"] = 5] = "ERROR";
    TokenParserState2[TokenParserState2["SEPARATOR"] = 6] = "SEPARATOR";
  })(TokenParserState || (TokenParserState = {}));
  function TokenParserStateToString(state) {
    return ["VALUE", "KEY", "COLON", "COMMA", "ENDED", "ERROR", "SEPARATOR"][state];
  }
  var defaultOpts2 = {
    paths: void 0,
    keepStack: true,
    separator: void 0,
    emitPartialValues: false
  };
  var TokenParserError = class _TokenParserError extends Error {
    constructor(message) {
      super(message);
      Object.setPrototypeOf(this, _TokenParserError.prototype);
    }
  };
  var TokenParser = class {
    constructor(opts) {
      this.state = TokenParserState.VALUE;
      this.mode = void 0;
      this.key = void 0;
      this.value = void 0;
      this.stack = [];
      opts = Object.assign(Object.assign({}, defaultOpts2), opts);
      if (opts.paths) {
        this.paths = opts.paths.map((path) => {
          if (path === void 0 || path === "$*")
            return void 0;
          if (!path.startsWith("$"))
            throw new TokenParserError(`Invalid selector "${path}". Should start with "$".`);
          const pathParts = path.split(".").slice(1);
          if (pathParts.includes(""))
            throw new TokenParserError(`Invalid selector "${path}". ".." syntax not supported.`);
          return pathParts;
        });
      }
      this.keepStack = opts.keepStack || false;
      this.separator = opts.separator;
      if (!opts.emitPartialValues) {
        this.emitPartial = () => {
        };
      }
    }
    shouldEmit() {
      if (!this.paths)
        return true;
      return this.paths.some((path) => {
        var _a;
        if (path === void 0)
          return true;
        if (path.length !== this.stack.length)
          return false;
        for (let i = 0; i < path.length - 1; i++) {
          const selector2 = path[i];
          const key = this.stack[i + 1].key;
          if (selector2 === "*")
            continue;
          if (selector2 !== (key === null || key === void 0 ? void 0 : key.toString()))
            return false;
        }
        const selector = path[path.length - 1];
        if (selector === "*")
          return true;
        return selector === ((_a = this.key) === null || _a === void 0 ? void 0 : _a.toString());
      });
    }
    push() {
      this.stack.push({
        key: this.key,
        value: this.value,
        mode: this.mode,
        emit: this.shouldEmit()
      });
    }
    pop() {
      const value = this.value;
      let emit;
      ({
        key: this.key,
        value: this.value,
        mode: this.mode,
        emit
      } = this.stack.pop());
      this.state = this.mode !== void 0 ? TokenParserState.COMMA : TokenParserState.VALUE;
      this.emit(value, emit);
    }
    emit(value, emit) {
      if (!this.keepStack && this.value && this.stack.every((item) => !item.emit)) {
        delete this.value[this.key];
      }
      if (emit) {
        this.onValue({
          value,
          key: this.key,
          parent: this.value,
          stack: this.stack
        });
      }
      if (this.stack.length === 0) {
        if (this.separator) {
          this.state = TokenParserState.SEPARATOR;
        } else if (this.separator === void 0) {
          this.end();
        }
      }
    }
    emitPartial(value) {
      if (!this.shouldEmit())
        return;
      if (this.state === TokenParserState.KEY) {
        this.onValue({
          value: void 0,
          key: value,
          parent: this.value,
          stack: this.stack,
          partial: true
        });
        return;
      }
      this.onValue({
        value,
        key: this.key,
        parent: this.value,
        stack: this.stack,
        partial: true
      });
    }
    get isEnded() {
      return this.state === TokenParserState.ENDED;
    }
    write({ token, value, partial }) {
      try {
        if (partial) {
          this.emitPartial(value);
          return;
        }
        if (this.state === TokenParserState.VALUE) {
          if (token === tokenType_default.STRING || token === tokenType_default.NUMBER || token === tokenType_default.TRUE || token === tokenType_default.FALSE || token === tokenType_default.NULL) {
            if (this.mode === TokenParserMode.OBJECT) {
              this.value[this.key] = value;
              this.state = TokenParserState.COMMA;
            } else if (this.mode === TokenParserMode.ARRAY) {
              this.value.push(value);
              this.state = TokenParserState.COMMA;
            }
            this.emit(value, this.shouldEmit());
            return;
          }
          if (token === tokenType_default.LEFT_BRACE) {
            this.push();
            if (this.mode === TokenParserMode.OBJECT) {
              this.value = this.value[this.key] = {};
            } else if (this.mode === TokenParserMode.ARRAY) {
              const val = {};
              this.value.push(val);
              this.value = val;
            } else {
              this.value = {};
            }
            this.mode = TokenParserMode.OBJECT;
            this.state = TokenParserState.KEY;
            this.key = void 0;
            this.emitPartial();
            return;
          }
          if (token === tokenType_default.LEFT_BRACKET) {
            this.push();
            if (this.mode === TokenParserMode.OBJECT) {
              this.value = this.value[this.key] = [];
            } else if (this.mode === TokenParserMode.ARRAY) {
              const val = [];
              this.value.push(val);
              this.value = val;
            } else {
              this.value = [];
            }
            this.mode = TokenParserMode.ARRAY;
            this.state = TokenParserState.VALUE;
            this.key = 0;
            this.emitPartial();
            return;
          }
          if (this.mode === TokenParserMode.ARRAY && token === tokenType_default.RIGHT_BRACKET && this.value.length === 0) {
            this.pop();
            return;
          }
        }
        if (this.state === TokenParserState.KEY) {
          if (token === tokenType_default.STRING) {
            this.key = value;
            this.state = TokenParserState.COLON;
            this.emitPartial();
            return;
          }
          if (token === tokenType_default.RIGHT_BRACE && Object.keys(this.value).length === 0) {
            this.pop();
            return;
          }
        }
        if (this.state === TokenParserState.COLON) {
          if (token === tokenType_default.COLON) {
            this.state = TokenParserState.VALUE;
            return;
          }
        }
        if (this.state === TokenParserState.COMMA) {
          if (token === tokenType_default.COMMA) {
            if (this.mode === TokenParserMode.ARRAY) {
              this.state = TokenParserState.VALUE;
              this.key += 1;
              return;
            }
            if (this.mode === TokenParserMode.OBJECT) {
              this.state = TokenParserState.KEY;
              return;
            }
          }
          if (token === tokenType_default.RIGHT_BRACE && this.mode === TokenParserMode.OBJECT || token === tokenType_default.RIGHT_BRACKET && this.mode === TokenParserMode.ARRAY) {
            this.pop();
            return;
          }
        }
        if (this.state === TokenParserState.SEPARATOR) {
          if (token === tokenType_default.SEPARATOR && value === this.separator) {
            this.state = TokenParserState.VALUE;
            return;
          }
        }
        if (token === tokenType_default.SEPARATOR && this.state !== TokenParserState.SEPARATOR && Array.from(value).map((n) => n.charCodeAt(0)).every((n) => n === charset.SPACE || n === charset.NEWLINE || n === charset.CARRIAGE_RETURN || n === charset.TAB)) {
          return;
        }
        throw new TokenParserError(`Unexpected ${tokenType_default[token]} (${JSON.stringify(value)}) in state ${TokenParserStateToString(this.state)}`);
      } catch (err) {
        this.error(err);
      }
    }
    error(err) {
      if (this.state !== TokenParserState.ENDED) {
        this.state = TokenParserState.ERROR;
      }
      this.onError(err);
    }
    end() {
      if (this.state !== TokenParserState.VALUE && this.state !== TokenParserState.SEPARATOR || this.stack.length > 0) {
        this.error(new Error(`Parser ended in mid-parsing (state: ${TokenParserStateToString(this.state)}). Either not all the data was received or the data was invalid.`));
      } else {
        this.state = TokenParserState.ENDED;
        this.onEnd();
      }
    }
    /* eslint-disable-next-line @typescript-eslint/no-unused-vars */
    onValue(parsedElementInfo) {
      throw new TokenParserError(`Can't emit data before the "onValue" callback has been set up.`);
    }
    onError(err) {
      throw err;
    }
    onEnd() {
    }
  };

  // scripts/stream-import/decoder.mjs
  var modernKey = (key) => key.startsWith("silly_tavern_") ? "rp_hub_" + key.slice("silly_tavern_".length) : key;
  var protectionType = "rp-hub-data-protection-backup";
  var shouldSkipEntryKey = (key) => {
    const raw = String(key || "");
    const logical = raw.startsWith("__ls__:") ? raw.slice("__ls__:".length) : raw;
    const modern = modernKey(logical);
    if (modern === "rp_hub_auto_backup_config") return false;
    return modern.startsWith("rp_hub_auto_backup_");
  };
  var legacyEntryPrefix = new TextEncoder().encode('{"key":"');
  var legacyKeyPrefix = new TextEncoder().encode("rp_hub_auto_backup_");
  var keptBackupKey = new TextEncoder().encode("rp_hub_auto_backup_config");
  var localStorageNeedles = [
    new TextEncoder().encode('"rp_hub_auto_backup_'),
    new TextEncoder().encode('"silly_tavern_auto_backup_')
  ];
  var isSpaceByte = (c) => c === 32 || c === 9 || c === 10 || c === 13;
  var NULL_BYTES = Uint8Array.from([110, 117, 108, 108]);
  var trailingBackslashes = (bytes) => {
    let count = 0;
    for (let k = bytes.length - 1; k >= 0 && bytes[k] === BACKSLASH; k--) count++;
    return count;
  };
  var QUOTE = 34;
  var BACKSLASH = 92;
  var scanStringEnd = (bytes, from) => {
    for (let i = from; i < bytes.length; i++) {
      const c = bytes[i];
      if (c === BACKSLASH) {
        i++;
        continue;
      }
      if (c === QUOTE) return i;
    }
    return -1;
  };
  var decodeKeyBytes = (bytes, start, end) => {
    const raw = new TextDecoder().decode(bytes.subarray(start, end));
    if (raw.indexOf("\\") < 0) return raw;
    try {
      return JSON.parse('"' + raw + '"');
    } catch (_) {
      return raw;
    }
  };
  var equalsAt = (hay, at, needle) => {
    if (at + needle.length > hay.length) return false;
    for (let j = 0; j < needle.length; j++) if (hay[at + j] !== needle[j]) return false;
    return true;
  };
  var indexOfBytes = (hay, needle, from) => {
    const first = needle[0];
    let at = hay.indexOf(first, Math.max(0, from));
    while (at >= 0) {
      if (equalsAt(hay, at, needle)) return at;
      at = hay.indexOf(first, at + 1);
    }
    return -1;
  };
  var scalarTokens = /* @__PURE__ */ new Set([tokenType_default.STRING, tokenType_default.NUMBER, tokenType_default.TRUE, tokenType_default.FALSE, tokenType_default.NULL]);
  var openTokens = /* @__PURE__ */ new Set([tokenType_default.LEFT_BRACE, tokenType_default.LEFT_BRACKET]);
  var closeTokens = /* @__PURE__ */ new Set([tokenType_default.RIGHT_BRACE, tokenType_default.RIGHT_BRACKET]);
  var utf8 = new TextEncoder();
  var ASCII_RUN = /^[\x00-\x7f]*$/;
  var stringByteLength = (value) => {
    const length = value.length;
    if (length > 4096 && ASCII_RUN.test(value)) return length + 2;
    let bytes = 2;
    for (let i = 0; i < length; i++) {
      const code = value.charCodeAt(i);
      bytes += code < 128 ? 1 : code < 2048 ? 2 : code >= 55296 && code <= 57343 ? 2 : 3;
    }
    return bytes;
  };
  var BackupStreamDecoder = class {
    constructor(options = {}) {
      const { emit, maxUnitBytes = 32 * 1024 * 1024 } = options;
      this.emit = typeof emit === "function" ? emit : () => {
      };
      this.pick = options && Array.isArray(options.pick) && options.pick.length ? new Set(options.pick) : null;
      this.survey = !!(options && options.survey);
      this.allowMomentsOnly = options?.allowMomentsOnly === true;
      this.allowProtection = options?.allowProtection === true;
      this.sawDatabaseRecord = false;
      this.stringSkip = null;
      this.maxUnitBytes = maxUnitBytes;
      this.frames = [];
      this.records = /* @__PURE__ */ new Map();
      this.metadata = {};
      this.entryCounts = { entries: 0 };
      this.bytes = 0;
      this.lastToken = 0;
      this.depthLimit = 96;
      this.active = null;
      this.maxUnit = 0;
      this.rootClosed = false;
      this.sawEntries = false;
      this.skippedEntries = [];
      this.spans = [];
      this.entrySkips = 0;
      this.entriesOpen = -1;
      this.entriesClose = -1;
      this.muted = null;
      this.pendingSkip = null;
      this.skipState = null;
      this.offsetAdjust = 0;
      this.tokenizer = new Tokenizer({ stringBufferSize: 64 * 1024, numberBufferSize: 128 });
      this.textDecoder = new TextDecoder("utf-8", { fatal: true });
      this.validator = new TokenParser({ paths: [], keepStack: false });
      this.tokenizer.onToken = (info) => {
        this.sawColon = info.token === tokenType_default.COLON;
        if (this.fastString !== void 0) {
          if (info.token !== tokenType_default.STRING) throw this.failure("\u5907\u4EFD\u5B57\u7B26\u4E32\u89E3\u6790\u72B6\u6001\u5F02\u5E38");
          info.value = this.fastString;
          this.fastString = void 0;
        }
        this.token(info);
      };
      this.tokenizer.onEnd = () => {
        if (!this.validator.isEnded) this.validator.end();
      };
    }
    failure(message, path = this.currentPath()) {
      const error = new Error(message);
      error.path = "$" + path.map((item) => typeof item === "number" ? `[${item}]` : `.${String(item).slice(0, 100)}`).join("");
      error.offset = this.lastToken;
      return error;
    }
    currentPath() {
      const frame = this.frames.at(-1);
      if (!frame) return [];
      return [...frame.path, frame.kind === "array" ? frame.index : frame.key];
    }
    locate(path) {
      if (path[0] === "entries" && typeof path[1] === "number") {
        return { source: "entries", id: path[1], relative: path.slice(2) };
      }
      if (path[0] === "databases" && ["RPHubDB", "main", "SillyTavernDB"].includes(path[1])) {
        const start = path[2] === "store" ? 3 : path[1] === "main" && typeof path[2] === "number" ? 2 : -1;
        if (start < 0 || path.length <= start) return null;
        const id = path[start];
        if (typeof id === "number") return { source: "database:" + path[1], id, relative: path.slice(start + 1) };
        return { source: "database:" + path[1], id, relative: ["value", ...path.slice(start + 1)], mapKey: id };
      }
      return null;
    }
    record(location) {
      const identity = JSON.stringify([location.source, location.id]);
      let record = this.records.get(identity);
      if (!record) {
        record = { source: location.source, entry: location.id, key: location.mapKey, hasValue: false, array: false, count: 0 };
        this.records.set(identity, record);
      }
      return record;
    }
    completeRecord(location, offset = this.lastToken) {
      const identity = JSON.stringify([location.source, location.id]);
      const record = this.records.get(identity);
      if (record && record.skipped) {
        this.skippedEntries.push({
          key: record.key,
          bytes: Math.max(0, offset - (record.skipStart || offset))
        });
        this.records.delete(identity);
        return;
      }
      if (!record || typeof record.key !== "string" || !record.key || !record.hasValue) {
        throw this.failure("\u5907\u4EFD\u6761\u76EE\u7F3A\u5C11\u6709\u6548\u7684\u5B58\u50A8\u952E\u6216 value");
      }
      record.key = record.key.startsWith("__ls__:") ? record.key : modernKey(record.key);
      this.emit({ kind: "record", ...record });
      this.entryCounts[record.source] = (this.entryCounts[record.source] || 0) + 1;
      this.records.delete(identity);
    }
    capture(path, info, accept) {
      const parser = new TokenParser({ paths: ["$"], keepStack: true });
      const active = { path, parser, start: info.offset + this.offsetAdjust, accept };
      this.active = active;
      parser.onValue = ({ value, stack }) => {
        if (stack.length) return;
        if (typeof value === "string" && value.length > this.maxUnitBytes)
          throw this.failure("\u5355\u6761\u8BB0\u5F55\u8D85\u8FC7 " + this.maxUnitBytes / 1048576 + " MB\uFF0C\u8BF7\u5207\u6362\u8BFB\u53D6\u6863\u4F4D\uFF1B\u539F\u6570\u636E\u672A\u6539\u52A8", path);
        const bytes = typeof value === "string" ? stringByteLength(value) : utf8.encode(JSON.stringify(value)).length;
        if (bytes > this.maxUnitBytes) throw this.failure("\u5355\u6761\u8BB0\u5F55\u8D85\u8FC7 " + this.maxUnitBytes / 1048576 + " MB\uFF0C\u8BF7\u5207\u6362\u8BFB\u53D6\u6863\u4F4D\uFF1B\u539F\u6570\u636E\u672A\u6539\u52A8", path);
        this.maxUnit = Math.max(this.maxUnit, bytes);
        active.accept(value, bytes);
        this.active = null;
      };
      parser.write(info);
    }
    route(path, info) {
      const token = info.token;
      if (path.length === 1 && ["type", "__rphub_backup__", "version"].includes(path[0]) && scalarTokens.has(token)) {
        this.metadata[path[0]] = info.value;
        if (path[0] === "type" && info.value === protectionType && !this.allowProtection) {
          throw this.failure("\u6570\u636E\u4FDD\u62A4\u6587\u4EF6\u8BF7\u4F7F\u7528\u300C\u81EA\u5B9A\u4E49\u6062\u590D\u300D\uFF0C\u5148\u6838\u5BF9\u8981\u6062\u590D\u7684\u5185\u5BB9", path);
        }
      }
      if (path.length === 1 && path[0] === "entries") {
        if (token !== tokenType_default.LEFT_BRACKET) throw this.failure("entries \u5FC5\u987B\u662F\u6570\u7EC4", path);
        this.sawEntries = true;
        this.entriesOpen = info.offset + this.offsetAdjust + 1;
      }
      const location = this.locate(path);
      if (location) {
        const relative = location.relative;
        if (!relative.length && token === tokenType_default.NULL) return;
        const record = this.record(location);
        if (!relative.length) {
          if (token !== tokenType_default.LEFT_BRACE) throw this.failure("\u5907\u4EFD\u6761\u76EE\u5FC5\u987B\u662F\u5BF9\u8C61", path);
          return;
        }
        if (relative.length === 1 && ["key", "k"].includes(relative[0])) {
          if (!scalarTokens.has(token) || typeof info.value !== "string") throw this.failure("\u5B58\u50A8\u952E\u5FC5\u987B\u662F\u5B57\u7B26\u4E32", path);
          record.key = info.value;
          return;
        }
        if (relative.length === 1 && ["value", "v"].includes(relative[0])) {
          record.hasValue = true;
          record.array = token === tokenType_default.LEFT_BRACKET;
          if (this.shouldSkipKey(record.key)) {
            if (location.source.startsWith("database:") && record.key) this.sawDatabaseRecord = true;
            if (location.mapKey && !record.array) {
              this.records.delete(JSON.stringify([location.source, location.id]));
              this.mute(info, record.key);
              return;
            }
            record.skipped = true;
            record.count = 0;
            record.skipStart = typeof info.offset === "number" ? info.offset + this.offsetAdjust : this.bytes;
            return;
          }
          if (!record.array) {
            this.capture(path, info, (value, bytes) => {
              this.emit({ kind: "unit", source: record.source, entry: record.entry, part: 0, value, bytes });
              record.count = 1;
              if (location.mapKey) this.completeRecord(location);
            });
          }
          return;
        }
        if (relative.length === 2 && ["value", "v"].includes(relative[0]) && typeof relative[1] === "number" && record.array) {
          if (record.skipped) return;
          this.capture(path, info, (value, bytes) => {
            this.emit({ kind: "unit", source: record.source, entry: record.entry, part: relative[1], value, bytes }, record.key);
            record.count++;
          });
          return;
        }
      }
      if (path.length === 3 && path[0] === "webStorage" && path[1] === "localStorage") {
        if (this.shouldSkipKey(path[2])) {
          if (token !== tokenType_default.NULL) this.mute(info, path[2]);
          return;
        }
        this.capture(path, info, (value, bytes) => {
          this.emit({ kind: "localStorage", key: path[2], value, bytes });
        });
      }
      if (path.length === 4 && path[0] === "databases" && !["RPHubDB", "main", "SillyTavernDB"].includes(path[1])) {
        this.capture(path, info, (value, bytes) => {
          this.emit({ kind: "companion", database: path[1], store: path[2], part: path[3], value, bytes });
        });
      }
    }
    // [rphub 2.9.038] 旧版自动备份快照还有第二个落脚点：webStorage.localStorage。
    //   导出端（app.js 的 collectLocalStorageDump）把整份 localStorage 原样写进这里，
    //   旧快照就是一条上百 MB 的字符串值。entries 里的旧快照 2.9.034/036 已经按字节跳过，
    //   但这条路径压根没走 shouldSkipEntryKey —— 整份旧包会被 TokenParser 组装出来，
    //   再 stringify + utf8 编码各复制一份，三份同时活着。带旧备份的外来包就是死在这里。
    //   这里只吞 token、不构造值：validator 照常校验结构，其余一概不落地。
    mute(info, key) {
      this.muted = { depth: 0, opened: false, key: String(key || ""), start: info.offset + this.offsetAdjust };
    }
    trackMuted(info) {
      const state = this.muted;
      const token = info.token;
      if (openTokens.has(token)) {
        state.depth++;
        state.opened = true;
        return;
      }
      if (closeTokens.has(token)) {
        state.depth--;
        if (state.opened && state.depth === 0) this.endMute();
        return;
      }
      if (!state.opened && state.depth === 0 && scalarTokens.has(token) && !info.partial) this.endMute();
    }
    endMute() {
      this.pendingSkip = { key: this.muted.key, start: this.muted.start };
      this.muted = null;
    }
    settleSkip() {
      if (!this.pendingSkip) return;
      const item = this.pendingSkip;
      this.pendingSkip = null;
      this.skippedEntries.push({ key: item.key, bytes: Math.max(0, this.lastToken - item.start) });
    }
    token(info) {
      const frame = this.frames.at(-1);
      const token = info.token;
      const keyToken = frame?.kind === "object" && frame.expectKey && token === tokenType_default.STRING;
      if (keyToken && ["__proto__", "constructor", "prototype"].includes(info.value)) {
        throw this.failure("\u5907\u4EFD\u5305\u542B\u4E0D\u5B89\u5168\u7684\u5BF9\u8C61\u5C5E\u6027\u540D\uFF1A" + info.value);
      }
      this.validator.write(info);
      this.lastToken = info.offset + this.offsetAdjust;
      this.settleSkip();
      const wasActive = !!this.active;
      if (wasActive) this.active.parser.write(info);
      if (keyToken) {
        frame.key = info.value;
        frame.expectKey = false;
        return;
      } else if (token === tokenType_default.COLON) return;
      else if (token === tokenType_default.COMMA) {
        if (frame.kind === "array") frame.index++;
        else frame.expectKey = true;
        return;
      } else if (!wasActive && !this.muted && !closeTokens.has(token)) this.route(this.currentPath(), info);
      if (openTokens.has(token)) {
        const path = this.currentPath();
        if (!this.frames.length && token !== tokenType_default.LEFT_BRACE) throw this.failure("\u5907\u4EFD\u6839\u8282\u70B9\u5FC5\u987B\u662F\u5BF9\u8C61", path);
        if (this.frames.length >= this.depthLimit) throw this.failure("\u5907\u4EFD\u5D4C\u5957\u5C42\u7EA7\u8FC7\u6DF1", path);
        this.frames.push({ path, kind: token === tokenType_default.LEFT_BRACE ? "object" : "array", index: 0, key: void 0, expectKey: true });
      } else if (closeTokens.has(token)) {
        const closed = this.frames.pop();
        if (closed && closed.kind === "array" && closed.path.length === 1 && closed.path[0] === "entries")
          this.entriesClose = info.offset + this.offsetAdjust;
        const location = this.locate(closed.path);
        if (location && !location.relative.length) this.completeRecord(location, info.offset + this.offsetAdjust);
        if (location?.mapKey && location.relative.length === 1 && location.relative[0] === "value" && closed.kind === "array") this.completeRecord(location, info.offset + this.offsetAdjust);
        if (!this.frames.length) this.rootClosed = true;
      }
      if (this.muted) this.trackMuted(info);
    }
    // [rphub 2.9.036] 分片喂 tokenizer：遇到旧版快照条目就在这里把整段字节吞掉，
    //   只补一个 null 占位。整段不产生任何 token，也不会长出一个 164MB 的对象。
    feedSlice(bytes, start, end) {
      if (end <= start) return;
      const text = this.textDecoder.decode(bytes.subarray(start, end), { stream: true });
      if (!text) return;
      if (this.survey || text.length < 260) {
        this.tokenizer.write(text);
        return;
      }
      let from = 0;
      for (let at = text.indexOf(':"'); at >= 0; at = text.indexOf(':"', at + 2)) {
        const start2 = at + 2;
        let stop = start2;
        const limit = Math.min(text.length, start2 + 32768);
        for (; stop < limit; stop++) {
          const code = text.charCodeAt(stop);
          if (code === 34 || code < 32 || code === 65279) break;
          if (code === 92) {
            if (!'"\\/bfnrt'.includes(text[stop + 1])) break;
            stop++;
          }
        }
        if (stop >= limit || text[stop] !== '"' || stop - start2 < 256) continue;
        if (at > from) this.tokenizer.write(text.slice(from, at));
        this.sawColon = false;
        this.tokenizer.write(":");
        from = at + 1;
        if (!this.sawColon) continue;
        const literal = text.slice(from, stop + 1);
        this.fastString = JSON.parse(literal);
        this.tokenizer.write('""');
        this.offsetAdjust += utf8.encode(literal).length - 2;
        from = stop + 1;
        at = stop - 1;
      }
      if (from < text.length) this.tokenizer.write(text.slice(from));
    }
    atEntriesElement() {
      const frames = this.frames;
      const array = frames[1];
      return frames.length === 2 && array.kind === "array" && array.path.length === 1 && array.path[0] === "entries";
    }
    legacyKeyAt(bytes, hit) {
      const start = hit + legacyEntryPrefix.length;
      const stop = Math.min(bytes.length, start + 512);
      const end = scanStringEnd(bytes.subarray(0, stop), start);
      if (end < 0) return "";
      return decodeKeyBytes(bytes, start, end);
    }
    // 仅在字符串外调用。逐字节走到最近结构符，避免为缺席的括号反复搜到块尾。
    nextStructural(bytes, from) {
      for (let i = from; i < bytes.length; i++) {
        const c = bytes[i];
        if (c === QUOTE || c === 123 || c === 125 || c === 91 || c === 93) return i;
      }
      return bytes.length;
    }
    // [rphub 2.9.039] 导出端把整份 localStorage 原样写进 webStorage.localStorage，旧快照就是那里的
    //   一个「值是一整份旧包」的字符串成员。这条分支原先只有 mute（不构造值），可 tokenizer 会把
    //   大字符串整条建出来（实测 5MB 也只有一个 token），那一次分配躲不掉。所以改成和 entries
    //   一样：喂 tokenizer 之前按字节整段吞掉，只补 null 占位。
    inLocalStorageContainer() {
      const frames = this.frames;
      if (frames.length !== 3) return false;
      const local = frames[2];
      return local.kind === "object" && local.path.length === 2 && local.path[0] === "webStorage" && local.path[1] === "localStorage";
    }
    findLocalStorageSkip(bytes, from) {
      for (const needle of localStorageNeedles) {
        let at = indexOfBytes(bytes, needle, from);
        while (at >= 0) {
          let i = at - 1;
          while (i >= 0 && isSpaceByte(bytes[i])) i--;
          if (i < 0 || bytes[i] !== 123 && bytes[i] !== 44) {
            at = indexOfBytes(bytes, needle, at + 1);
            continue;
          }
          const keyStart = at + 1;
          const keyEnd = scanStringEnd(bytes, keyStart);
          if (keyEnd < 0) return null;
          let j = keyEnd + 1;
          while (j < bytes.length && isSpaceByte(bytes[j])) j++;
          if (bytes[j] !== 58) {
            at = indexOfBytes(bytes, needle, at + 1);
            continue;
          }
          j++;
          while (j < bytes.length && isSpaceByte(bytes[j])) j++;
          if (bytes[j] !== QUOTE) {
            at = indexOfBytes(bytes, needle, at + 1);
            continue;
          }
          const key = decodeKeyBytes(bytes, keyStart, keyEnd);
          if (!this.shouldSkipKey(key)) {
            at = indexOfBytes(bytes, needle, at + 1);
            continue;
          }
          return { hit: at, key, valueStart: j };
        }
      }
      return null;
    }
    // 该不该整段跳过：旧快照永远跳；auto_backup_config 永远留；
    //   survey 全跳（只清点体积）；有 pick 时未选中的也跳。
    shouldSkipKey(key) {
      const raw = String(key || "");
      if (shouldSkipEntryKey(raw)) return true;
      if (this.survey) return true;
      if (!this.pick) return false;
      const logical = modernKey(raw);
      if (logical === "rp_hub_auto_backup_config") return false;
      return !(this.pick.has(raw) || this.pick.has(logical));
    }
    skipLegacyString(bytes, from) {
      const state = this.stringSkip;
      const total = bytes.length;
      let i = state.started ? from : from + 1;
      state.started = true;
      while (i < total) {
        const q = bytes.indexOf(QUOTE, i);
        if (q < 0) {
          const run = trailingBackslashes(bytes);
          state.tail = run === total ? state.tail + run : run;
          return total;
        }
        let backslashes = 0;
        for (let k = q - 1; k >= 0 && bytes[k] === BACKSLASH; k--) backslashes++;
        if (q === backslashes) backslashes += state.tail;
        state.tail = 0;
        i = q + 1;
        if ((backslashes & 1) === 0) {
          const skipped = this.bytes + q + 1 - state.start;
          this.skippedEntries.push({ key: state.key, bytes: skipped });
          this.offsetAdjust += skipped - 4;
          this.stringSkip = null;
          this.feedSlice(NULL_BYTES, 0, 4);
          return i;
        }
      }
      return total;
    }
    skipLegacyEntry(bytes, from) {
      const state = this.skipState;
      const total = bytes.length;
      let i = from;
      while (i < total) {
        if (state.inStr) {
          const q = bytes.indexOf(QUOTE, i);
          if (q < 0) {
            const run = trailingBackslashes(bytes);
            state.tail = run === total ? state.tail + run : run;
            return total;
          }
          let backslashes = 0;
          for (let k = q - 1; k >= 0 && bytes[k] === BACKSLASH; k--) backslashes++;
          if (q === backslashes) backslashes += state.tail;
          state.tail = 0;
          i = q + 1;
          if ((backslashes & 1) === 0) state.inStr = false;
          continue;
        }
        const c = bytes[i];
        if (c === QUOTE) {
          state.inStr = true;
          i++;
          continue;
        }
        if (c === 123 || c === 91) {
          state.depth++;
          i++;
          continue;
        }
        if (c === 125 || c === 93) {
          state.depth--;
          i++;
          if (state.depth === 0) {
            const end = this.bytes + i;
            const skipped = end - state.start;
            if (this.survey) {
              this.spans.push({ key: state.key, start: state.start, end });
              this.entrySkips += 1;
            }
            this.skippedEntries.push({ key: state.key, bytes: skipped });
            this.offsetAdjust += skipped - 4;
            this.skipState = null;
            this.feedSlice(NULL_BYTES, 0, 4);
            return i;
          }
          continue;
        }
        const next = this.nextStructural(bytes, i);
        if (next >= total) {
          state.tail = 0;
          return total;
        }
        i = next;
      }
      return total;
    }
    write(bytes) {
      try {
        if (this.entryTail) {
          const joined = new Uint8Array(this.entryTail.length + bytes.length);
          joined.set(this.entryTail);
          joined.set(bytes, this.entryTail.length);
          this.entryTail = null;
          bytes = joined;
        }
        const total = bytes.byteLength;
        let from = 0;
        let local;
        while (from < total) {
          if (this.skipState) {
            from = this.skipLegacyEntry(bytes, from);
            continue;
          }
          if (this.stringSkip) {
            from = this.skipLegacyString(bytes, from);
            continue;
          }
          let hit = indexOfBytes(bytes, legacyEntryPrefix, from);
          if (!this.pick && !this.survey) {
            while (hit >= 0) {
              const at = hit + legacyEntryPrefix.length;
              if (equalsAt(bytes, at, legacyKeyPrefix) && !equalsAt(bytes, at, keptBackupKey)) break;
              hit = indexOfBytes(bytes, legacyEntryPrefix, hit + 1);
            }
          }
          if (local === void 0 || local && local.hit < from) local = this.findLocalStorageSkip(bytes, from);
          if (local && (hit < 0 || local.hit < hit)) {
            this.feedSlice(bytes, from, local.valueStart);
            this.stringSkip = { key: local.key, start: this.bytes + local.valueStart, tail: 0, started: false };
            from = this.skipLegacyString(bytes, local.valueStart);
            continue;
          }
          if (hit < 0 && this.survey) {
            const tail = bytes.lastIndexOf(123);
            if (tail >= from && total - tail < legacyEntryPrefix.length && equalsAt(legacyEntryPrefix, 0, bytes.subarray(tail))) {
              this.feedSlice(bytes, from, tail);
              if (this.atEntriesElement()) {
                this.entryTail = Uint8Array.from(bytes.subarray(tail));
                this.bytes += tail;
                return;
              }
              from = tail;
            }
          }
          if (hit < 0) {
            this.feedSlice(bytes, from, total);
            break;
          }
          this.feedSlice(bytes, from, hit);
          if (!this.atEntriesElement()) {
            this.feedSlice(bytes, hit, hit + 1);
            from = hit + 1;
            continue;
          }
          const keyStart = hit + legacyEntryPrefix.length;
          if (this.survey && total - keyStart < 512 && scanStringEnd(bytes, keyStart) < 0) {
            this.entryTail = Uint8Array.from(bytes.subarray(hit));
            this.bytes += hit;
            return;
          }
          const entryKey = this.legacyKeyAt(bytes, hit);
          if (!entryKey || !this.shouldSkipKey(entryKey)) {
            this.feedSlice(bytes, hit, hit + 1);
            from = hit + 1;
            continue;
          }
          this.skipState = { depth: 0, inStr: false, tail: 0, start: this.bytes + hit, key: entryKey };
          from = this.skipLegacyEntry(bytes, hit);
        }
        this.bytes += total;
        const earliest = this.active?.start ?? (this.skipState || this.stringSkip ? this.bytes : this.lastToken);
        if (this.bytes - earliest > this.maxUnitBytes + total) {
          throw this.failure("\u5F53\u524D\u5B57\u7B26\u4E32\u6216\u5355\u6761\u8BB0\u5F55\u8D85\u8FC7 " + this.maxUnitBytes / 1048576 + " MB\uFF0C\u8BF7\u5207\u6362\u8BFB\u53D6\u6863\u4F4D");
        }
      } catch (error) {
        if (error instanceof TokenizerError || error instanceof TokenParserError) {
          error.message = "JSON \u8BED\u6CD5\u9519\u8BEF\uFF0C\u6587\u4EF6\u53EF\u80FD\u635F\u574F\u6216\u5305\u542B\u591A\u4F59\u5185\u5BB9";
        }
        error.offset ??= this.lastToken;
        error.path ??= "$" + this.currentPath().map((part) => "." + String(part)).join("");
        throw error;
      }
    }
    end() {
      if (this.entryTail) throw this.failure("\u6587\u4EF6\u7ED3\u5C3E\u4E0D\u5B8C\u6574\uFF0C\u539F\u6570\u636E\u672A\u6539\u52A8");
      this.settleSkip();
      try {
        const tail = this.textDecoder.decode();
        if (tail) this.tokenizer.write(tail);
        if (!this.tokenizer.isEnded) this.tokenizer.end();
      } catch (_) {
        throw this.failure("\u6587\u4EF6\u7ED3\u5C3E\u4E0D\u5B8C\u6574\uFF0C\u539F\u6570\u636E\u672A\u6539\u52A8");
      }
      if (!this.rootClosed || this.active || this.records.size || this.skipState || this.muted || this.stringSkip)
        throw this.failure("\u5907\u4EFD\u4E0D\u5B8C\u6574\uFF0C\u4E0D\u80FD\u542F\u7528");
      if (this.metadata.type !== "rp-hub-complete-backup" && this.metadata.type !== protectionType && !this.metadata.__rphub_backup__ && !this.sawDatabaseRecord && !Object.keys(this.entryCounts).some((key) => key.startsWith("database:"))) {
        throw this.failure("\u672A\u8BC6\u522B\u4E3A RP-Hub \u5168\u91CF\u5907\u4EFD");
      }
      const source = this.sawEntries ? "entries" : ["database:RPHubDB", "database:main", "database:SillyTavernDB"].find((key) => this.entryCounts[key] > 0);
      if ((!source || !this.entryCounts[source]) && this.metadata.type !== protectionType && !this.survey && !this.pick && !this.allowMomentsOnly)
        throw this.failure("\u5907\u4EFD\u6CA1\u6709\u53EF\u7528\u7684\u4E3B\u5E93\u6761\u76EE");
      const grouped = /* @__PURE__ */ new Map();
      for (const item of this.skippedEntries) {
        const key = String(item.key || "");
        if (!key) continue;
        const row = grouped.get(key) || { key, bytes: 0, count: 0 };
        row.bytes += Math.max(0, Number(item.bytes) || 0);
        row.count += 1;
        grouped.set(key, row);
      }
      const items = [...grouped.values()].sort((a, b) => b.bytes - a.bytes);
      let contiguous = this.survey && this.spans.length > 0;
      if (contiguous && this.entriesOpen >= 0 && this.entriesClose >= 0) {
        contiguous = this.spans[0].start === this.entriesOpen && this.spans[this.spans.length - 1].end === this.entriesClose;
        for (let i = 1; contiguous && i < this.spans.length; i++)
          if (this.spans[i].start - this.spans[i - 1].end !== 1) contiguous = false;
      } else contiguous = false;
      return {
        source,
        metadata: this.metadata,
        counts: this.entryCounts,
        maxUnitBytes: this.maxUnit,
        skipped: this.skippedEntries,
        items,
        spans: contiguous ? this.spans : [],
        entriesOpen: this.entriesOpen,
        entriesClose: this.entriesClose,
        indexed: contiguous
      };
    }
  };

  // scripts/stream-import/storage.mjs
  var stores = {
    restore_sessions: "id",
    restore_units: ["session", "source", "entry", "part"],
    restore_records: ["session", "source", "entry"],
    restore_web: ["session", "key"],
    restore_companions: ["session", "database", "store", "part"]
  };
  var momentsRank = (item) => item.database === "sf_moments_db" && item.store === "moments" ? 0 : item.database === "SakuraMomentsDB" && item.store === "moments" ? 1 : item.database === "moments" && item.store === "list" ? 2 : -1;
  function upgrade(db) {
    if (!db.objectStoreNames.contains("store")) db.createObjectStore("store");
    for (const [name, keyPath] of Object.entries(stores)) {
      if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath });
    }
  }
  var resultOf = (request) => new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  var completed = (tx) => new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error || new Error("\u5BFC\u5165\u5DF2\u53D6\u6D88"));
    tx.onerror = () => {
    };
  });
  var rangeOf = (...keys) => IDBKeyRange.bound(keys, [...keys, []]);
  var STAGING_DB_NAME = "RPHubStagingDB";
  var openStagingDbs = /* @__PURE__ */ new Set();
  function formatStorageError(error) {
    const name = String(error?.name || "");
    const raw = String(error?.message || error || "").trim();
    if (/^无法打开导入暂存数据库|存储诊断：/.test(raw)) return raw;
    if (/disk.?full|ENOSPC|SQLITE_FULL|no space left|磁盘已满/i.test(raw)) {
      return "\u78C1\u76D8\u5DF2\u6EE1\uFF0C\u65E0\u6CD5\u5199\u5165\u5BFC\u5165\u6682\u5B58\u6570\u636E\u3002\u8BF7\u91CA\u653E\u7A7A\u95F4\u540E\u91CD\u8BD5\uFF0C\u539F\u6570\u636E\u672A\u6539\u52A8\u3002";
    }
    if (name === "QuotaExceededError" || /quota|配额不足/i.test(raw)) {
      return "\u6D4F\u89C8\u5668\u5B58\u50A8\u914D\u989D\u4E0D\u8DB3\uFF0C\u65E0\u6CD5\u5199\u5165\u5BFC\u5165\u6682\u5B58\u6570\u636E\u3002\u8BF7\u68C0\u67E5\u53EF\u7528\u7A7A\u95F4\u6216\u5206\u6279\u5BFC\u5165\uFF0C\u539F\u6570\u636E\u672A\u6539\u52A8\u3002";
    }
    if (/internal error opening backing store|backing store|leveldb|ioerror|sqlite/i.test(raw) || name === "UnknownError" && /indexeddb|database|backing|store/i.test(raw)) {
      return `\u65E0\u6CD5\u6253\u5F00\u5BFC\u5165\u6682\u5B58\u6570\u636E\u5E93\u3002\u8BF7\u5173\u95ED\u5E76\u91CD\u5F00\u8F6F\u4EF6\u540E\u91CD\u8BD5\uFF0C\u82E5\u4ECD\u5931\u8D25\u8BF7\u68C0\u67E5\u53EF\u7528\u7A7A\u95F4\u3002\u539F\u6570\u636E\u672A\u6539\u52A8\u3002\uFF08\u5E95\u5C42\u539F\u56E0\uFF1A${raw}\uFF09`;
    }
    return raw || "\u6570\u636E\u5E93\u64CD\u4F5C\u5931\u8D25\uFF0C\u539F\u6570\u636E\u672A\u6539\u52A8";
  }
  var database = () => new Promise((resolve, reject) => {
    const request = indexedDB.open(STAGING_DB_NAME, 1);
    let settled = false;
    const timer = setTimeout(() => fail(new Error("\u6253\u5F00\u6570\u636E\u5E93\u8D85\u65F6\uFF0C\u8BF7\u5173\u95ED\u5176\u4ED6\u8F6F\u4EF6\u9875\u9762\u540E\u91CD\u8BD5")), 15e3);
    function fail(error) {
      settled = true;
      clearTimeout(timer);
      const translated = new Error(formatStorageError(error));
      if (error && typeof error === "object" && error.name) translated.rawName = error.name;
      translated.cause = error;
      reject(translated);
    }
    request.onupgradeneeded = () => upgrade(request.result);
    request.onblocked = () => fail(new Error("\u6570\u636E\u5E93\u88AB\u5176\u4ED6\u9875\u9762\u5360\u7528\uFF0C\u8BF7\u5173\u95ED\u5176\u4ED6\u9875\u9762\u540E\u91CD\u8BD5"));
    request.onerror = () => fail(request.error);
    request.onsuccess = () => {
      clearTimeout(timer);
      const db = request.result;
      if (settled) {
        db.close();
        return;
      }
      openStagingDbs.add(db);
      const rawClose = db.close.bind(db);
      db.close = () => {
        openStagingDbs.delete(db);
        return rawClose();
      };
      db.onversionchange = () => db.close();
      db.onclose = () => openStagingDbs.delete(db);
      resolve(db);
    };
  });
  async function saveSession(db, session) {
    const tx = db.transaction("restore_sessions", "readwrite");
    tx.objectStore("restore_sessions").put(session);
    await completed(tx);
  }
  async function each(db, name, range, fn) {
    const tx = db.transaction(name);
    const done = completed(tx);
    const request = tx.objectStore(name).openCursor(range);
    let failure;
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      try {
        fn(cursor.value);
        cursor.continue();
      } catch (error) {
        failure = error;
        tx.abort();
      }
    };
    try {
      await done;
    } catch (error) {
      throw failure || error;
    }
  }
  var StagingSink = class {
    constructor(db, session) {
      Object.assign(this, { db, session, queue: [] });
      this.tally = /* @__PURE__ */ new Map();
    }
    emit(item, key) {
      if (item.kind === "unit" && typeof key === "string" && key.startsWith("rp_hub_chat_") && Number.isSafeInteger(item.bytes) && item.bytes > 0 && item.bytes <= 131072) {
        const last = this.queue[this.queue.length - 1];
        if (last?.rows && last.source === item.source && last.entry === item.entry && last.part + last.rows.length === item.part && last.rows.length < 128 && last.bytes + item.bytes <= 131072) {
          last.rows.push({ part: item.part, value: item.value });
          last.bytes += item.bytes;
          return;
        }
        const { value, ...meta } = item;
        this.queue.push({ ...meta, rows: [{ part: item.part, value }] });
        return;
      }
      this.queue.push(item);
    }
    async flush() {
      if (!this.queue.length) return;
      const id = (item) => JSON.stringify([item.source, item.entry]);
      const prepared = [];
      for (const { kind, ...item } of this.queue) {
        if (kind === "unit") {
          const key = id(item);
          const tally = this.tally.get(key) || { count: 0, bytes: 0, maxPartBytes: 0 };
          tally.count += item.rows?.length ?? 1;
          tally.bytes += Number(item.bytes) || 0;
          tally.maxPartBytes = tally.maxPartBytes !== null && Number.isSafeInteger(item.bytes) && item.bytes > 0 ? Math.max(tally.maxPartBytes, item.bytes) : null;
          this.tally.set(key, tally);
        } else if (kind === "record") {
          const tally = this.tally.get(id(item)) || { count: 0, bytes: 0 };
          this.tally.delete(id(item));
          if (tally.count !== item.count)
            throw new Error("\u6682\u5B58\u8BB0\u5F55\u4E0D\u5B8C\u6574\uFF1A" + item.key);
          item.bytes = tally.bytes;
          item.maxPartBytes = tally.maxPartBytes ?? null;
        }
        prepared.push([kind, item]);
      }
      const tx = this.db.transaction(Object.keys(stores).slice(1), "readwrite");
      const names = { unit: "restore_units", record: "restore_records", localStorage: "restore_web", companion: "restore_companions" };
      for (const [kind, item] of prepared) {
        tx.objectStore(names[kind]).put({ ...item, session: this.session });
      }
      await completed(tx);
      this.queue.length = 0;
    }
  };
  async function validate(db, session, source, wait2, maxCollectionBytes = 128 * 1048576, onStep) {
    const last = /* @__PURE__ */ new Map();
    await each(db, "restore_records", rangeOf(session, source), (item) => {
      last.set(item.key, item);
      if (last.size > 1e5) throw new Error("\u5907\u4EFD\u5B58\u50A8\u9879\u8D85\u8FC7 10 \u4E07\u9879");
    });
    const deleted = /* @__PURE__ */ new Set();
    const summary = { records: last.size, cards: 0, messages: 0, memories: 0 };
    let done = 0;
    for (const [key, record] of last) {
      await wait2();
      onStep?.(++done, last.size);
      if (key.startsWith("rp_hub_b1_memory_state_")) {
        const meta = (await resultOf(db.transaction("restore_units").objectStore("restore_units").get([session, source, record.entry, 0])))?.value;
        const scope = key.slice("rp_hub_b1_memory_state_".length);
        if (!scope || !meta || meta.schema !== 1 || !/^[a-f0-9]{32}$/.test(meta.revision) || typeof meta.deleted !== "boolean")
          throw new Error("\u8BB0\u5FC6\u7248\u672C\u8BB0\u5F55\u635F\u574F\uFF1A" + key);
        const body = "rp_hub_classic_memories_" + scope;
        if (meta.deleted) deleted.add(body);
        else if (!last.get(body)?.array) throw new Error("\u8BB0\u5FC6\u7248\u672C\u8BB0\u5F55\u7F3A\u5C11\u6B63\u6587\uFF1A" + body);
      }
      if (key.startsWith("rp_hub_classic_memories_") && !record.array) throw new Error("\u8BB0\u5FC6\u6B63\u6587\u5FC5\u987B\u662F\u6570\u7EC4\uFF1A" + key);
      if (key === "rp_hub_characters" && !record.array) throw new Error("\u89D2\u8272\u5361\u96C6\u5408\u5FC5\u987B\u662F\u6570\u7EC4");
      let bytes = Number(record.bytes);
      if (!Number.isFinite(bytes)) {
        bytes = 0;
        let count = 0;
        await each(db, "restore_units", rangeOf(session, source, record.entry), (unit) => {
          bytes += Number(unit.bytes) || 0;
          count += unit.rows?.length ?? 1;
        });
        if (count !== record.count) throw new Error("\u6682\u5B58\u8BB0\u5F55\u4E0D\u5B8C\u6574\uFF1A" + key);
      }
      if (key !== "rp_hub_characters" && !key.startsWith("rp_hub_chat_") && !key.startsWith("rp_hub_classic_memories_") && bytes > maxCollectionBytes)
        throw new Error("\u5355\u4E2A\u6570\u636E\u96C6\u5408\u8D85\u8FC7 " + maxCollectionBytes / 1048576 + " MB\uFF0C\u8BF7\u5207\u6362\u8BFB\u53D6\u6863\u4F4D\u6216\u62C6\u5206\u5907\u4EFD\uFF1A" + key);
      if (key === "rp_hub_characters") summary.cards = record.count;
      if (key.startsWith("rp_hub_chat_") && record.array) summary.messages += record.count;
      if (key.startsWith("rp_hub_classic_memories_")) summary.memories += record.count;
    }
    for (const key of deleted) summary.memories -= last.get(key)?.count || 0;
    return { plan: [...last.values()], deleted: [...deleted], summary };
  }

  // scripts/stream-import/profiles.mjs
  var MB = 1048576;
  var profiles = Object.freeze([
    { id: "light", name: "\u7701\u5185\u5B58", chunkBytes: 65536, unitBytes: 16 * MB, collectionBytes: 64 * MB },
    { id: "balanced", name: "\u5747\u8861", chunkBytes: 262144, unitBytes: 32 * MB, collectionBytes: 128 * MB },
    { id: "fast", name: "\u9AD8\u901F", chunkBytes: MB, unitBytes: 64 * MB, collectionBytes: 256 * MB }
  ]);
  var profile = (id) => profiles.find((item) => item.id === id) || profiles[1];

  // scripts/stream-import/worker.mjs
  (() => {
    const module = { exports: {} }, exports = module.exports;
    !(function(f) {
      typeof module != "undefined" && typeof exports == "object" ? module.exports = f() : typeof define != "undefined" && define.amd ? define(f) : (typeof self != "undefined" ? self : this).fflate = f();
    })(function() {
      var _e = {};
      "use strict";
      var t = (typeof module != "undefined" && typeof exports == "object" ? function(_f) {
        "use strict";
        var e2, t2 = ";var __w=require('worker_threads');__w.parentPort.on('message',function(m){onmessage({data:m})}),postMessage=function(m,t){__w.parentPort.postMessage(m,t)},close=process.exit;self=global";
        try {
          e2 = __require("worker_threads").Worker;
        } catch (e3) {
        }
        exports.default = e2 ? function(r2, n2, o2, a2, s2) {
          var u2 = false, i2 = new e2(r2 + t2, { eval: true }).on("error", (function(e3) {
            return s2(e3, null);
          })).on("message", (function(e3) {
            return s2(null, e3);
          })).on("exit", (function(e3) {
            e3 && !u2 && s2(Error("exited with code " + e3), null);
          }));
          return i2.postMessage(o2, a2), i2.terminate = function() {
            return u2 = true, e2.prototype.terminate.call(i2);
          }, i2;
        } : function(e3, t3, r2, n2, o2) {
          setImmediate((function() {
            return o2(Error("async operations unsupported - update to Node 12+ (or Node 10-11 with the --experimental-worker CLI flag)"), null);
          }));
          var a2 = function() {
          };
          return { terminate: a2, postMessage: a2 };
        };
        return _f;
      } : function(_f) {
        "use strict";
        var e2 = {};
        _f.default = function(r2, t2, s2, a2, n2) {
          var o2 = new Worker(e2[t2] || (e2[t2] = URL.createObjectURL(new Blob([r2 + ';addEventListener("error",function(e){e=e.error;postMessage({$e$:[e.message,e.code,e.stack]})})'], { type: "text/javascript" }))));
          return o2.onmessage = function(e3) {
            var r3 = e3.data, t3 = r3.$e$;
            if (t3) {
              var s3 = Error(t3[0]);
              s3.code = t3[1], s3.stack = t3[2], n2(s3, null);
            } else n2(null, r3);
          }, o2.postMessage(s2, a2), o2;
        };
        return _f;
      })({}), n = Uint8Array, r = Uint16Array, e = Int32Array, i = new n([0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0, 0, 0, 0]), o = new n([0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13, 0, 0]), s = new n([16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]), a = function(t2, n2) {
        for (var i2 = new r(31), o2 = 0; o2 < 31; ++o2) i2[o2] = n2 += 1 << t2[o2 - 1];
        var s2 = new e(i2[30]);
        for (o2 = 1; o2 < 30; ++o2) for (var a2 = i2[o2]; a2 < i2[o2 + 1]; ++a2) s2[a2] = a2 - i2[o2] << 5 | o2;
        return { b: i2, r: s2 };
      }, u = a(i, 2), h = u.b, f = u.r;
      h[28] = 258, f[258] = 28;
      for (var l = a(o, 0), c = l.b, p = l.r, v = new r(32768), d = 0; d < 32768; ++d) {
        var g = (43690 & d) >> 1 | (21845 & d) << 1;
        v[d] = ((65280 & (g = (61680 & (g = (52428 & g) >> 2 | (13107 & g) << 2)) >> 4 | (3855 & g) << 4)) >> 8 | (255 & g) << 8) >> 1;
      }
      var y = function(t2, n2, e2) {
        for (var i2 = t2.length, o2 = 0, s2 = new r(n2); o2 < i2; ++o2) t2[o2] && ++s2[t2[o2] - 1];
        var a2, u2 = new r(n2);
        for (o2 = 1; o2 < n2; ++o2) u2[o2] = u2[o2 - 1] + s2[o2 - 1] << 1;
        if (e2) {
          a2 = new r(1 << n2);
          var h2 = 15 - n2;
          for (o2 = 0; o2 < i2; ++o2) if (t2[o2]) for (var f2 = o2 << 4 | t2[o2], l2 = n2 - t2[o2], c2 = u2[t2[o2] - 1]++ << l2, p2 = c2 | (1 << l2) - 1; c2 <= p2; ++c2) a2[v[c2] >> h2] = f2;
        } else for (a2 = new r(i2), o2 = 0; o2 < i2; ++o2) t2[o2] && (a2[o2] = v[u2[t2[o2] - 1]++] >> 15 - t2[o2]);
        return a2;
      }, m = new n(288);
      for (d = 0; d < 144; ++d) m[d] = 8;
      for (d = 144; d < 256; ++d) m[d] = 9;
      for (d = 256; d < 280; ++d) m[d] = 7;
      for (d = 280; d < 288; ++d) m[d] = 8;
      var b = new n(32);
      for (d = 0; d < 32; ++d) b[d] = 5;
      var w = y(m, 9, 0), x = y(m, 9, 1), z = y(b, 5, 0), k = y(b, 5, 1), M = function(t2) {
        for (var n2 = t2[0], r2 = 1; r2 < t2.length; ++r2) t2[r2] > n2 && (n2 = t2[r2]);
        return n2;
      }, S = function(t2, n2, r2) {
        var e2 = n2 / 8 | 0;
        return (t2[e2] | t2[e2 + 1] << 8) >> (7 & n2) & r2;
      }, A = function(t2, n2) {
        var r2 = n2 / 8 | 0;
        return (t2[r2] | t2[r2 + 1] << 8 | t2[r2 + 2] << 16) >> (7 & n2);
      }, T = function(t2) {
        return (t2 + 7) / 8 | 0;
      }, D = function(t2, r2, e2) {
        return (null == r2 || r2 < 0) && (r2 = 0), (null == e2 || e2 > t2.length) && (e2 = t2.length), new n(t2.subarray(r2, e2));
      };
      _e.FlateErrorCode = { UnexpectedEOF: 0, InvalidBlockType: 1, InvalidLengthLiteral: 2, InvalidDistance: 3, StreamFinished: 4, NoStreamHandler: 5, InvalidHeader: 6, NoCallback: 7, InvalidUTF8: 8, ExtraFieldTooLong: 9, InvalidDate: 10, FilenameTooLong: 11, StreamFinishing: 12, InvalidZipData: 13, UnknownCompressionMethod: 14 };
      var C = ["unexpected EOF", "invalid block type", "invalid length/literal", "invalid distance", "stream finished", "no stream handler", , "no callback", "invalid UTF-8 data", "extra field too long", "date not in range 1980-2099", "filename too long", "stream finishing", "invalid zip data"], I = function(t2, n2, r2) {
        var e2 = Error(n2 || C[t2]);
        if (e2.code = t2, Error.captureStackTrace && Error.captureStackTrace(e2, I), !r2) throw e2;
        return e2;
      }, U = function(t2, r2, e2, a2) {
        var u2 = t2.length, f2 = a2 ? a2.length : 0;
        if (!u2 || r2.f && !r2.l) return e2 || new n(0);
        var l2 = !e2, p2 = l2 || 2 != r2.i, v2 = r2.i;
        l2 && (e2 = new n(3 * u2));
        var d2 = function(t3) {
          var r3 = e2.length;
          if (t3 > r3) {
            var i2 = new n(Math.max(2 * r3, t3));
            i2.set(e2), e2 = i2;
          }
        }, g2 = r2.f || 0, m2 = r2.p || 0, b2 = r2.b || 0, w2 = r2.l, z2 = r2.d, C2 = r2.m, U2 = r2.n, F2 = 8 * u2;
        do {
          if (!w2) {
            g2 = S(t2, m2, 1);
            var E2 = S(t2, m2 + 1, 3);
            if (m2 += 3, !E2) {
              var Z2 = t2[(J2 = T(m2) + 4) - 4] | t2[J2 - 3] << 8, q2 = J2 + Z2;
              if (q2 > u2) {
                v2 && I(0);
                break;
              }
              p2 && d2(b2 + Z2), e2.set(t2.subarray(J2, q2), b2), r2.b = b2 += Z2, r2.p = m2 = 8 * q2, r2.f = g2;
              continue;
            }
            if (1 == E2) w2 = x, z2 = k, C2 = 9, U2 = 5;
            else if (2 == E2) {
              var O2 = S(t2, m2, 31) + 257, G2 = S(t2, m2 + 10, 15) + 4, L2 = O2 + S(t2, m2 + 5, 31) + 1;
              m2 += 14;
              for (var H2 = new n(L2), j2 = new n(19), N2 = 0; N2 < G2; ++N2) j2[s[N2]] = S(t2, m2 + 3 * N2, 7);
              m2 += 3 * G2;
              var P2 = M(j2), B2 = (1 << P2) - 1, Y2 = y(j2, P2, 1);
              for (N2 = 0; N2 < L2; ) {
                var J2, K2 = Y2[S(t2, m2, B2)];
                if (m2 += 15 & K2, (J2 = K2 >> 4) < 16) H2[N2++] = J2;
                else {
                  var Q2 = 0, R2 = 0;
                  for (16 == J2 ? (R2 = 3 + S(t2, m2, 3), m2 += 2, Q2 = H2[N2 - 1]) : 17 == J2 ? (R2 = 3 + S(t2, m2, 7), m2 += 3) : 18 == J2 && (R2 = 11 + S(t2, m2, 127), m2 += 7); R2--; ) H2[N2++] = Q2;
                }
              }
              var V2 = H2.subarray(0, O2), W2 = H2.subarray(O2);
              C2 = M(V2), U2 = M(W2), w2 = y(V2, C2, 1), z2 = y(W2, U2, 1);
            } else I(1);
            if (m2 > F2) {
              v2 && I(0);
              break;
            }
          }
          p2 && d2(b2 + 131072);
          for (var X2 = (1 << C2) - 1, $2 = (1 << U2) - 1, _2 = m2; ; _2 = m2) {
            var tt2 = (Q2 = w2[A(t2, m2) & X2]) >> 4;
            if ((m2 += 15 & Q2) > F2) {
              v2 && I(0);
              break;
            }
            if (Q2 || I(2), tt2 < 256) e2[b2++] = tt2;
            else {
              if (256 == tt2) {
                _2 = m2, w2 = null;
                break;
              }
              var nt2 = tt2 - 254;
              tt2 > 264 && (nt2 = S(t2, m2, (1 << (it2 = i[N2 = tt2 - 257])) - 1) + h[N2], m2 += it2);
              var rt2 = z2[A(t2, m2) & $2], et2 = rt2 >> 4;
              if (rt2 || I(3), m2 += 15 & rt2, W2 = c[et2], et2 > 3) {
                var it2 = o[et2];
                W2 += A(t2, m2) & (1 << it2) - 1, m2 += it2;
              }
              if (m2 > F2) {
                v2 && I(0);
                break;
              }
              p2 && d2(b2 + 131072);
              var ot2 = b2 + nt2;
              if (b2 < W2) {
                var st2 = f2 - W2, at2 = Math.min(W2, ot2);
                for (st2 + b2 < 0 && I(3); b2 < at2; ++b2) e2[b2] = a2[st2 + b2];
              }
              for (; b2 < ot2; ++b2) e2[b2] = e2[b2 - W2];
            }
          }
          r2.l = w2, r2.p = _2, r2.b = b2, r2.f = g2, w2 && (g2 = 1, r2.m = C2, r2.d = z2, r2.n = U2);
        } while (!g2);
        return b2 != e2.length && l2 ? D(e2, 0, b2) : e2.subarray(0, b2);
      }, F = function(t2, n2, r2) {
        var e2 = n2 / 8 | 0;
        t2[e2] |= r2 <<= 7 & n2, t2[e2 + 1] |= r2 >> 8;
      }, E = function(t2, n2, r2) {
        var e2 = n2 / 8 | 0;
        t2[e2] |= r2 <<= 7 & n2, t2[e2 + 1] |= r2 >> 8, t2[e2 + 2] |= r2 >> 16;
      }, Z = function(t2, e2) {
        for (var i2 = [], o2 = 0; o2 < t2.length; ++o2) t2[o2] && i2.push({ s: o2, f: t2[o2] });
        var s2 = i2.length, a2 = i2.slice();
        if (!s2) return { t: N, l: 0 };
        if (1 == s2) {
          var u2 = new n(i2[0].s + 1);
          return u2[i2[0].s] = 1, { t: u2, l: 1 };
        }
        i2.sort((function(t3, n2) {
          return t3.f - n2.f;
        })), i2.push({ s: -1, f: 25001 });
        var h2 = i2[0], f2 = i2[1], l2 = 0, c2 = 1, p2 = 2;
        for (i2[0] = { s: -1, f: h2.f + f2.f, l: h2, r: f2 }; c2 != s2 - 1; ) h2 = i2[i2[l2].f < i2[p2].f ? l2++ : p2++], f2 = i2[l2 != c2 && i2[l2].f < i2[p2].f ? l2++ : p2++], i2[c2++] = { s: -1, f: h2.f + f2.f, l: h2, r: f2 };
        var v2 = a2[0].s;
        for (o2 = 1; o2 < s2; ++o2) a2[o2].s > v2 && (v2 = a2[o2].s);
        var d2 = new r(v2 + 1), g2 = q(i2[c2 - 1], d2, 0);
        if (g2 > e2) {
          o2 = 0;
          var y2 = 0, m2 = g2 - e2, b2 = 1 << m2;
          for (a2.sort((function(t3, n2) {
            return d2[n2.s] - d2[t3.s] || t3.f - n2.f;
          })); o2 < s2; ++o2) {
            var w2 = a2[o2].s;
            if (!(d2[w2] > e2)) break;
            y2 += b2 - (1 << g2 - d2[w2]), d2[w2] = e2;
          }
          for (y2 >>= m2; y2 > 0; ) {
            var x2 = a2[o2].s;
            d2[x2] < e2 ? y2 -= 1 << e2 - d2[x2]++ - 1 : ++o2;
          }
          for (; o2 >= 0 && y2; --o2) {
            var z2 = a2[o2].s;
            d2[z2] == e2 && (--d2[z2], ++y2);
          }
          g2 = e2;
        }
        return { t: new n(d2), l: g2 };
      }, q = function(t2, n2, r2) {
        return -1 == t2.s ? Math.max(q(t2.l, n2, r2 + 1), q(t2.r, n2, r2 + 1)) : n2[t2.s] = r2;
      }, O = function(t2) {
        for (var n2 = t2.length; n2 && !t2[--n2]; ) ;
        for (var e2 = new r(++n2), i2 = 0, o2 = t2[0], s2 = 1, a2 = function(t3) {
          e2[i2++] = t3;
        }, u2 = 1; u2 <= n2; ++u2) if (t2[u2] == o2 && u2 != n2) ++s2;
        else {
          if (!o2 && s2 > 2) {
            for (; s2 > 138; s2 -= 138) a2(32754);
            s2 > 2 && (a2(s2 > 10 ? s2 - 11 << 5 | 28690 : s2 - 3 << 5 | 12305), s2 = 0);
          } else if (s2 > 3) {
            for (a2(o2), --s2; s2 > 6; s2 -= 6) a2(8304);
            s2 > 2 && (a2(s2 - 3 << 5 | 8208), s2 = 0);
          }
          for (; s2--; ) a2(o2);
          s2 = 1, o2 = t2[u2];
        }
        return { c: e2.subarray(0, i2), n: n2 };
      }, G = function(t2, n2) {
        for (var r2 = 0, e2 = 0; e2 < n2.length; ++e2) r2 += t2[e2] * n2[e2];
        return r2;
      }, L = function(t2, n2, r2) {
        var e2 = r2.length, i2 = T(n2 + 2);
        t2[i2] = 255 & e2, t2[i2 + 1] = e2 >> 8, t2[i2 + 2] = 255 ^ t2[i2], t2[i2 + 3] = 255 ^ t2[i2 + 1];
        for (var o2 = 0; o2 < e2; ++o2) t2[i2 + o2 + 4] = r2[o2];
        return 8 * (i2 + 4 + e2);
      }, H = function(t2, n2, e2, a2, u2, h2, f2, l2, c2, p2, v2) {
        F(n2, v2++, e2), ++u2[256];
        for (var d2 = Z(u2, 15), g2 = d2.t, x2 = d2.l, k2 = Z(h2, 15), M2 = k2.t, S2 = k2.l, A2 = O(g2), T2 = A2.c, D2 = A2.n, C2 = O(M2), I2 = C2.c, U2 = C2.n, q2 = new r(19), H2 = 0; H2 < T2.length; ++H2) ++q2[31 & T2[H2]];
        for (H2 = 0; H2 < I2.length; ++H2) ++q2[31 & I2[H2]];
        for (var j2 = Z(q2, 7), N2 = j2.t, P2 = j2.l, B2 = 19; B2 > 4 && !N2[s[B2 - 1]]; --B2) ;
        var Y2, J2, K2, Q2, R2 = p2 + 5 << 3, V2 = G(u2, m) + G(h2, b) + f2, W2 = G(u2, g2) + G(h2, M2) + f2 + 14 + 3 * B2 + G(q2, N2) + 2 * q2[16] + 3 * q2[17] + 7 * q2[18];
        if (c2 >= 0 && R2 <= V2 && R2 <= W2) return L(n2, v2, t2.subarray(c2, c2 + p2));
        if (F(n2, v2, 1 + (W2 < V2)), v2 += 2, W2 < V2) {
          Y2 = y(g2, x2, 0), J2 = g2, K2 = y(M2, S2, 0), Q2 = M2;
          var X2 = y(N2, P2, 0);
          for (F(n2, v2, D2 - 257), F(n2, v2 + 5, U2 - 1), F(n2, v2 + 10, B2 - 4), v2 += 14, H2 = 0; H2 < B2; ++H2) F(n2, v2 + 3 * H2, N2[s[H2]]);
          v2 += 3 * B2;
          for (var $2 = [T2, I2], _2 = 0; _2 < 2; ++_2) {
            var tt2 = $2[_2];
            for (H2 = 0; H2 < tt2.length; ++H2) F(n2, v2, X2[rt2 = 31 & tt2[H2]]), v2 += N2[rt2], rt2 > 15 && (F(n2, v2, tt2[H2] >> 5 & 127), v2 += tt2[H2] >> 12);
          }
        } else Y2 = w, J2 = m, K2 = z, Q2 = b;
        for (H2 = 0; H2 < l2; ++H2) {
          var nt2 = a2[H2];
          if (nt2 > 255) {
            var rt2;
            E(n2, v2, Y2[257 + (rt2 = nt2 >> 18 & 31)]), v2 += J2[rt2 + 257], rt2 > 7 && (F(n2, v2, nt2 >> 23 & 31), v2 += i[rt2]);
            var et2 = 31 & nt2;
            E(n2, v2, K2[et2]), v2 += Q2[et2], et2 > 3 && (E(n2, v2, nt2 >> 5 & 8191), v2 += o[et2]);
          } else E(n2, v2, Y2[nt2]), v2 += J2[nt2];
        }
        return E(n2, v2, Y2[256]), v2 + J2[256];
      }, j = new e([65540, 131080, 131088, 131104, 262176, 1048704, 1048832, 2114560, 2117632]), N = new n(0), P = function(t2, s2, a2, u2, h2, l2) {
        var c2 = l2.z || t2.length, v2 = new n(u2 + c2 + 5 * (1 + Math.ceil(c2 / 7e3)) + h2), d2 = v2.subarray(u2, v2.length - h2), g2 = l2.l, y2 = 7 & (l2.r || 0);
        if (s2) {
          y2 && (d2[0] = l2.r >> 3);
          for (var m2 = j[s2 - 1], b2 = m2 >> 13, w2 = 8191 & m2, x2 = (1 << a2) - 1, z2 = l2.p || new r(32768), k2 = l2.h || new r(x2 + 1), M2 = Math.ceil(a2 / 3), S2 = 2 * M2, A2 = function(n2) {
            return (t2[n2] ^ t2[n2 + 1] << M2 ^ t2[n2 + 2] << S2) & x2;
          }, C2 = new e(25e3), I2 = new r(288), U2 = new r(32), F2 = 0, E2 = 0, Z2 = l2.i || 0, q2 = 0, O2 = l2.w || 0, G2 = 0; Z2 + 2 < c2; ++Z2) {
            var N2 = A2(Z2), P2 = 32767 & Z2, B2 = k2[N2];
            if (z2[P2] = B2, k2[N2] = P2, O2 <= Z2) {
              var Y2 = c2 - Z2;
              if ((F2 > 7e3 || q2 > 24576) && (Y2 > 423 || !g2)) {
                y2 = H(t2, d2, 0, C2, I2, U2, E2, q2, G2, Z2 - G2, y2), q2 = F2 = E2 = 0, G2 = Z2;
                for (var J2 = 0; J2 < 286; ++J2) I2[J2] = 0;
                for (J2 = 0; J2 < 30; ++J2) U2[J2] = 0;
              }
              var K2 = 2, Q2 = 0, R2 = w2, V2 = P2 - B2 & 32767;
              if (Y2 > 2 && N2 == A2(Z2 - V2)) for (var W2 = Math.min(b2, Y2) - 1, X2 = Math.min(32767, Z2), $2 = Math.min(258, Y2); V2 <= X2 && --R2 && P2 != B2; ) {
                if (t2[Z2 + K2] == t2[Z2 + K2 - V2]) {
                  for (var _2 = 0; _2 < $2 && t2[Z2 + _2] == t2[Z2 + _2 - V2]; ++_2) ;
                  if (_2 > K2) {
                    if (K2 = _2, Q2 = V2, _2 > W2) break;
                    var tt2 = Math.min(V2, _2 - 2), nt2 = 0;
                    for (J2 = 0; J2 < tt2; ++J2) {
                      var rt2 = Z2 - V2 + J2 & 32767, et2 = rt2 - z2[rt2] & 32767;
                      et2 > nt2 && (nt2 = et2, B2 = rt2);
                    }
                  }
                }
                V2 += (P2 = B2) - (B2 = z2[P2]) & 32767;
              }
              if (Q2) {
                C2[q2++] = 268435456 | f[K2] << 18 | p[Q2];
                var it2 = 31 & f[K2], ot2 = 31 & p[Q2];
                E2 += i[it2] + o[ot2], ++I2[257 + it2], ++U2[ot2], O2 = Z2 + K2, ++F2;
              } else C2[q2++] = t2[Z2], ++I2[t2[Z2]];
            }
          }
          for (Z2 = Math.max(Z2, O2); Z2 < c2; ++Z2) C2[q2++] = t2[Z2], ++I2[t2[Z2]];
          y2 = H(t2, d2, g2, C2, I2, U2, E2, q2, G2, Z2 - G2, y2), g2 || (l2.r = 7 & y2 | d2[y2 / 8 | 0] << 3, y2 -= 7, l2.h = k2, l2.p = z2, l2.i = Z2, l2.w = O2);
        } else {
          for (Z2 = l2.w || 0; Z2 < c2 + g2; Z2 += 65535) {
            var st2 = Z2 + 65535;
            st2 >= c2 && (d2[y2 / 8 | 0] = g2, st2 = c2), y2 = L(d2, y2 + 1, t2.subarray(Z2, st2));
          }
          l2.i = c2;
        }
        return D(v2, 0, u2 + T(y2) + h2);
      }, B = (function() {
        for (var t2 = new Int32Array(256), n2 = 0; n2 < 256; ++n2) {
          for (var r2 = n2, e2 = 9; --e2; ) r2 = (1 & r2 && -306674912) ^ r2 >>> 1;
          t2[n2] = r2;
        }
        return t2;
      })(), Y = function() {
        var t2 = -1;
        return { p: function(n2) {
          for (var r2 = t2, e2 = 0; e2 < n2.length; ++e2) r2 = B[255 & r2 ^ n2[e2]] ^ r2 >>> 8;
          t2 = r2;
        }, d: function() {
          return ~t2;
        } };
      }, J = function() {
        var t2 = 1, n2 = 0;
        return { p: function(r2) {
          for (var e2 = t2, i2 = n2, o2 = 0 | r2.length, s2 = 0; s2 != o2; ) {
            for (var a2 = Math.min(s2 + 2655, o2); s2 < a2; ++s2) i2 += e2 += r2[s2];
            e2 = (65535 & e2) + 15 * (e2 >> 16), i2 = (65535 & i2) + 15 * (i2 >> 16);
          }
          t2 = e2, n2 = i2;
        }, d: function() {
          return (255 & (t2 %= 65521)) << 24 | (65280 & t2) << 8 | (255 & (n2 %= 65521)) << 8 | n2 >> 8;
        } };
      }, K = function(t2, r2, e2, i2, o2) {
        if (!o2 && (o2 = { l: 1 }, r2.dictionary)) {
          var s2 = r2.dictionary.subarray(-32768), a2 = new n(s2.length + t2.length);
          a2.set(s2), a2.set(t2, s2.length), t2 = a2, o2.w = s2.length;
        }
        return P(t2, null == r2.level ? 6 : r2.level, null == r2.mem ? o2.l ? Math.ceil(1.5 * Math.max(8, Math.min(13, Math.log(t2.length)))) : 20 : 12 + r2.mem, e2, i2, o2);
      }, Q = function(t2, n2) {
        var r2 = {};
        for (var e2 in t2) r2[e2] = t2[e2];
        for (var e2 in n2) r2[e2] = n2[e2];
        return r2;
      }, R = function(t2, n2, r2) {
        for (var e2 = t2(), i2 = "" + t2, o2 = i2.slice(i2.indexOf("[") + 1, i2.lastIndexOf("]")).replace(/\s+/g, "").split(","), s2 = 0; s2 < e2.length; ++s2) {
          var a2 = e2[s2], u2 = o2[s2];
          if ("function" == typeof a2) {
            n2 += ";" + u2 + "=";
            var h2 = "" + a2;
            if (a2.prototype) if (-1 != h2.indexOf("[native code]")) {
              var f2 = h2.indexOf(" ", 8) + 1;
              n2 += h2.slice(f2, h2.indexOf("(", f2));
            } else for (var l2 in n2 += h2, a2.prototype) n2 += ";" + u2 + ".prototype." + l2 + "=" + a2.prototype[l2];
            else n2 += h2;
          } else r2[u2] = a2;
        }
        return n2;
      }, V = [], W = function(t2) {
        var n2 = [];
        for (var r2 in t2) t2[r2].buffer && n2.push((t2[r2] = new t2[r2].constructor(t2[r2])).buffer);
        return n2;
      }, X = function(n2, r2, e2, i2) {
        if (!V[e2]) {
          for (var o2 = "", s2 = {}, a2 = n2.length - 1, u2 = 0; u2 < a2; ++u2) o2 = R(n2[u2], o2, s2);
          V[e2] = { c: R(n2[a2], o2, s2), e: s2 };
        }
        var h2 = Q({}, V[e2].e);
        return (0, t.default)(V[e2].c + ";onmessage=function(e){for(var k in e.data)self[k]=e.data[k];onmessage=" + r2 + "}", e2, h2, W(h2), i2);
      }, $ = function() {
        return [n, r, e, i, o, s, h, c, x, k, v, C, y, M, S, A, T, D, I, U, Tt, it, ot];
      }, _ = function() {
        return [n, r, e, i, o, s, f, p, w, m, z, b, v, j, N, y, F, E, Z, q, O, G, L, H, T, D, P, K, kt, it];
      }, tt = function() {
        return [pt, gt, ct, Y, B];
      }, nt = function() {
        return [vt, dt];
      }, rt = function() {
        return [yt, ct, J];
      }, et = function() {
        return [mt];
      }, it = function(t2) {
        return postMessage(t2, [t2.buffer]);
      }, ot = function(t2) {
        return t2 && { out: t2.size && new n(t2.size), dictionary: t2.dictionary };
      }, st = function(t2, n2, r2, e2, i2, o2) {
        var s2 = X(r2, e2, i2, (function(t3, n3) {
          s2.terminate(), o2(t3, n3);
        }));
        return s2.postMessage([t2, n2], n2.consume ? [t2.buffer] : []), function() {
          s2.terminate();
        };
      }, at = function(t2) {
        return t2.ondata = function(t3, n2) {
          return postMessage([t3, n2], [t3.buffer]);
        }, function(n2) {
          n2.data.length ? (t2.push(n2.data[0], n2.data[1]), postMessage([n2.data[0].length])) : t2.flush();
        };
      }, ut = function(t2, n2, r2, e2, i2, o2, s2) {
        var a2, u2 = X(t2, e2, i2, (function(t3, r3) {
          t3 ? (u2.terminate(), n2.ondata.call(n2, t3)) : Array.isArray(r3) ? 1 == r3.length ? (n2.queuedSize -= r3[0], n2.ondrain && n2.ondrain(r3[0])) : (r3[1] && u2.terminate(), n2.ondata.call(n2, t3, r3[0], r3[1])) : s2(r3);
        }));
        u2.postMessage(r2), n2.queuedSize = 0, n2.push = function(t3, r3) {
          n2.ondata || I(5), a2 && n2.ondata(I(4, 0, 1), null, !!r3), n2.queuedSize += t3.length, u2.postMessage([t3, a2 = r3], [t3.buffer]);
        }, n2.terminate = function() {
          u2.terminate();
        }, o2 && (n2.flush = function() {
          u2.postMessage([]);
        });
      }, ht = function(t2, n2) {
        return t2[n2] | t2[n2 + 1] << 8;
      }, ft = function(t2, n2) {
        return (t2[n2] | t2[n2 + 1] << 8 | t2[n2 + 2] << 16 | t2[n2 + 3] << 24) >>> 0;
      }, lt = function(t2, n2) {
        return ft(t2, n2) + 4294967296 * ft(t2, n2 + 4);
      }, ct = function(t2, n2, r2) {
        for (; r2; ++n2) t2[n2] = r2, r2 >>>= 8;
      }, pt = function(t2, n2) {
        var r2 = n2.filename;
        if (t2[0] = 31, t2[1] = 139, t2[2] = 8, t2[8] = n2.level < 2 ? 4 : 9 == n2.level ? 2 : 0, t2[9] = 3, 0 != n2.mtime && ct(t2, 4, Math.floor(new Date(n2.mtime || Date.now()) / 1e3)), r2) {
          t2[3] = 8;
          for (var e2 = 0; e2 <= r2.length; ++e2) t2[e2 + 10] = r2.charCodeAt(e2);
        }
      }, vt = function(t2) {
        31 == t2[0] && 139 == t2[1] && 8 == t2[2] || I(6, "invalid gzip data");
        var n2 = t2[3], r2 = 10;
        4 & n2 && (r2 += 2 + (t2[10] | t2[11] << 8));
        for (var e2 = (n2 >> 3 & 1) + (n2 >> 4 & 1); e2 > 0; e2 -= !t2[r2++]) ;
        return r2 + (2 & n2);
      }, dt = function(t2) {
        var n2 = t2.length;
        return (t2[n2 - 4] | t2[n2 - 3] << 8 | t2[n2 - 2] << 16 | t2[n2 - 1] << 24) >>> 0;
      }, gt = function(t2) {
        return 10 + (t2.filename ? t2.filename.length + 1 : 0);
      }, yt = function(t2, n2) {
        var r2 = n2.level, e2 = 0 == r2 ? 0 : r2 < 6 ? 1 : 9 == r2 ? 3 : 2;
        if (t2[0] = 120, t2[1] = e2 << 6 | (n2.dictionary && 32), t2[1] |= 31 - (t2[0] << 8 | t2[1]) % 31, n2.dictionary) {
          var i2 = J();
          i2.p(n2.dictionary), ct(t2, 2, i2.d());
        }
      }, mt = function(t2, n2) {
        return (8 != (15 & t2[0]) || t2[0] >> 4 > 7 || (t2[0] << 8 | t2[1]) % 31) && I(6, "invalid zlib data"), (t2[1] >> 5 & 1) == +!n2 && I(6, "invalid zlib data: " + (32 & t2[1] ? "need" : "unexpected") + " dictionary"), 2 + (t2[1] >> 3 & 4);
      };
      function bt(t2, n2) {
        return "function" == typeof t2 && (n2 = t2, t2 = {}), this.ondata = n2, t2;
      }
      var wt = (function() {
        function t2(t3, r2) {
          if ("function" == typeof t3 && (r2 = t3, t3 = {}), this.ondata = r2, this.o = t3 || {}, this.s = { l: 0, i: 32768, w: 32768, z: 32768 }, this.b = new n(98304), this.o.dictionary) {
            var e2 = this.o.dictionary.subarray(-32768);
            this.b.set(e2, 32768 - e2.length), this.s.i = 32768 - e2.length;
          }
        }
        return t2.prototype.p = function(t3, n2) {
          this.ondata(K(t3, this.o, 0, 0, this.s), n2);
        }, t2.prototype.push = function(t3, r2) {
          this.ondata || I(5), this.s.l && I(4);
          var e2 = t3.length + this.s.z;
          if (e2 > this.b.length) {
            if (e2 > 2 * this.b.length - 32768) {
              var i2 = new n(-32768 & e2);
              i2.set(this.b.subarray(0, this.s.z)), this.b = i2;
            }
            var o2 = this.b.length - this.s.z;
            this.b.set(t3.subarray(0, o2), this.s.z), this.s.z = this.b.length, this.p(this.b, false), this.b.set(this.b.subarray(-32768)), this.b.set(t3.subarray(o2), 32768), this.s.z = t3.length - o2 + 32768, this.s.i = 32766, this.s.w = 32768;
          } else this.b.set(t3, this.s.z), this.s.z += t3.length;
          this.s.l = 1 & r2, (this.s.z > this.s.w + 8191 || r2) && (this.p(this.b, r2 || false), this.s.w = this.s.i, this.s.i -= 2);
        }, t2.prototype.flush = function() {
          this.ondata || I(5), this.s.l && I(4), this.p(this.b, false), this.s.w = this.s.i, this.s.i -= 2;
        }, t2;
      })();
      _e.Deflate = wt;
      var xt = /* @__PURE__ */ (function() {
        return function(t2, n2) {
          ut([_, function() {
            return [at, wt];
          }], this, bt.call(this, t2, n2), (function(t3) {
            var n3 = new wt(t3.data);
            onmessage = at(n3);
          }), 6, 1);
        };
      })();
      function zt(t2, n2, r2) {
        return r2 || (r2 = n2, n2 = {}), "function" != typeof r2 && I(7), st(t2, n2, [_], (function(t3) {
          return it(kt(t3.data[0], t3.data[1]));
        }), 0, r2);
      }
      function kt(t2, n2) {
        return K(t2, n2 || {}, 0, 0);
      }
      _e.AsyncDeflate = xt, _e.deflate = zt, _e.deflateSync = kt;
      var Mt = (function() {
        function t2(t3, r2) {
          "function" == typeof t3 && (r2 = t3, t3 = {}), this.ondata = r2;
          var e2 = t3 && t3.dictionary && t3.dictionary.subarray(-32768);
          this.s = { i: 0, b: e2 ? e2.length : 0 }, this.o = new n(32768), this.p = new n(0), e2 && this.o.set(e2);
        }
        return t2.prototype.e = function(t3) {
          if (this.ondata || I(5), this.d && I(4), this.p.length) {
            if (t3.length) {
              var r2 = new n(this.p.length + t3.length);
              r2.set(this.p), r2.set(t3, this.p.length), this.p = r2;
            }
          } else this.p = t3;
        }, t2.prototype.c = function(t3) {
          this.s.i = +(this.d = t3 || false);
          var n2 = this.s.b, r2 = U(this.p, this.s, this.o);
          this.ondata(D(r2, n2, this.s.b), this.d), this.o = D(r2, this.s.b - 32768), this.s.b = this.o.length, this.p = D(this.p, this.s.p / 8 | 0), this.s.p &= 7;
        }, t2.prototype.push = function(t3, n2) {
          this.e(t3), this.c(n2);
        }, t2;
      })();
      _e.Inflate = Mt;
      var St = /* @__PURE__ */ (function() {
        return function(t2, n2) {
          ut([$, function() {
            return [at, Mt];
          }], this, bt.call(this, t2, n2), (function(t3) {
            var n3 = new Mt(t3.data);
            onmessage = at(n3);
          }), 7, 0);
        };
      })();
      function At(t2, n2, r2) {
        return r2 || (r2 = n2, n2 = {}), "function" != typeof r2 && I(7), st(t2, n2, [$], (function(t3) {
          return it(Tt(t3.data[0], ot(t3.data[1])));
        }), 1, r2);
      }
      function Tt(t2, n2) {
        return U(t2, { i: 2 }, n2 && n2.out, n2 && n2.dictionary);
      }
      _e.AsyncInflate = St, _e.inflate = At, _e.inflateSync = Tt;
      var Dt = (function() {
        function t2(t3, n2) {
          this.c = Y(), this.l = 0, this.v = 1, wt.call(this, t3, n2);
        }
        return t2.prototype.push = function(t3, n2) {
          this.c.p(t3), this.l += t3.length, wt.prototype.push.call(this, t3, n2);
        }, t2.prototype.p = function(t3, n2) {
          var r2 = K(t3, this.o, this.v && gt(this.o), n2 && 8, this.s);
          this.v && (pt(r2, this.o), this.v = 0), n2 && (ct(r2, r2.length - 8, this.c.d()), ct(r2, r2.length - 4, this.l)), this.ondata(r2, n2);
        }, t2.prototype.flush = function() {
          wt.prototype.flush.call(this);
        }, t2;
      })();
      _e.Gzip = Dt, _e.Compress = Dt;
      var Ct = /* @__PURE__ */ (function() {
        return function(t2, n2) {
          ut([_, tt, function() {
            return [at, wt, Dt];
          }], this, bt.call(this, t2, n2), (function(t3) {
            var n3 = new Dt(t3.data);
            onmessage = at(n3);
          }), 8, 1);
        };
      })();
      function It(t2, n2, r2) {
        return r2 || (r2 = n2, n2 = {}), "function" != typeof r2 && I(7), st(t2, n2, [_, tt, function() {
          return [Ut];
        }], (function(t3) {
          return it(Ut(t3.data[0], t3.data[1]));
        }), 2, r2);
      }
      function Ut(t2, n2) {
        n2 || (n2 = {});
        var r2 = Y(), e2 = t2.length;
        r2.p(t2);
        var i2 = K(t2, n2, gt(n2), 8), o2 = i2.length;
        return pt(i2, n2), ct(i2, o2 - 8, r2.d()), ct(i2, o2 - 4, e2), i2;
      }
      _e.AsyncGzip = Ct, _e.AsyncCompress = Ct, _e.gzip = It, _e.compress = It, _e.gzipSync = Ut, _e.compressSync = Ut;
      var Ft = (function() {
        function t2(t3, n2) {
          this.v = 1, this.r = 0, Mt.call(this, t3, n2);
        }
        return t2.prototype.push = function(t3, r2) {
          if (Mt.prototype.e.call(this, t3), this.r += t3.length, this.v) {
            var e2 = this.p.subarray(this.v - 1), i2 = e2.length > 3 ? vt(e2) : 4;
            if (i2 > e2.length) {
              if (!r2) return;
            } else this.v > 1 && this.onmember && this.onmember(this.r - e2.length);
            this.p = e2.subarray(i2), this.v = 0;
          }
          Mt.prototype.c.call(this, r2), !this.s.f || this.s.l || r2 || (this.v = T(this.s.p) + 9, this.s = { i: 0 }, this.o = new n(0), this.push(new n(0), r2));
        }, t2;
      })();
      _e.Gunzip = Ft;
      var Et = /* @__PURE__ */ (function() {
        return function(t2, n2) {
          var r2 = this;
          ut([$, nt, function() {
            return [at, Mt, Ft];
          }], this, bt.call(this, t2, n2), (function(t3) {
            var n3 = new Ft(t3.data);
            n3.onmember = function(t4) {
              return postMessage(t4);
            }, onmessage = at(n3);
          }), 9, 0, (function(t3) {
            return r2.onmember && r2.onmember(t3);
          }));
        };
      })();
      function Zt(t2, n2, r2) {
        return r2 || (r2 = n2, n2 = {}), "function" != typeof r2 && I(7), st(t2, n2, [$, nt, function() {
          return [qt];
        }], (function(t3) {
          return it(qt(t3.data[0], t3.data[1]));
        }), 3, r2);
      }
      function qt(t2, r2) {
        var e2 = vt(t2);
        return e2 + 8 > t2.length && I(6, "invalid gzip data"), U(t2.subarray(e2, -8), { i: 2 }, r2 && r2.out || new n(dt(t2)), r2 && r2.dictionary);
      }
      _e.AsyncGunzip = Et, _e.gunzip = Zt, _e.gunzipSync = qt;
      var Ot = (function() {
        function t2(t3, n2) {
          this.c = J(), this.v = 1, wt.call(this, t3, n2);
        }
        return t2.prototype.push = function(t3, n2) {
          this.c.p(t3), wt.prototype.push.call(this, t3, n2);
        }, t2.prototype.p = function(t3, n2) {
          var r2 = K(t3, this.o, this.v && (this.o.dictionary ? 6 : 2), n2 && 4, this.s);
          this.v && (yt(r2, this.o), this.v = 0), n2 && ct(r2, r2.length - 4, this.c.d()), this.ondata(r2, n2);
        }, t2.prototype.flush = function() {
          wt.prototype.flush.call(this);
        }, t2;
      })();
      _e.Zlib = Ot;
      var Gt = /* @__PURE__ */ (function() {
        return function(t2, n2) {
          ut([_, rt, function() {
            return [at, wt, Ot];
          }], this, bt.call(this, t2, n2), (function(t3) {
            var n3 = new Ot(t3.data);
            onmessage = at(n3);
          }), 10, 1);
        };
      })();
      function Lt(t2, n2, r2) {
        return r2 || (r2 = n2, n2 = {}), "function" != typeof r2 && I(7), st(t2, n2, [_, rt, function() {
          return [Ht];
        }], (function(t3) {
          return it(Ht(t3.data[0], t3.data[1]));
        }), 4, r2);
      }
      function Ht(t2, n2) {
        n2 || (n2 = {});
        var r2 = J();
        r2.p(t2);
        var e2 = K(t2, n2, n2.dictionary ? 6 : 2, 4);
        return yt(e2, n2), ct(e2, e2.length - 4, r2.d()), e2;
      }
      _e.AsyncZlib = Gt, _e.zlib = Lt, _e.zlibSync = Ht;
      var jt = (function() {
        function t2(t3, n2) {
          Mt.call(this, t3, n2), this.v = t3 && t3.dictionary ? 2 : 1;
        }
        return t2.prototype.push = function(t3, n2) {
          if (Mt.prototype.e.call(this, t3), this.v) {
            if (this.p.length < 6 && !n2) return;
            this.p = this.p.subarray(mt(this.p, this.v - 1)), this.v = 0;
          }
          n2 && (this.p.length < 4 && I(6, "invalid zlib data"), this.p = this.p.subarray(0, -4)), Mt.prototype.c.call(this, n2);
        }, t2;
      })();
      _e.Unzlib = jt;
      var Nt = /* @__PURE__ */ (function() {
        return function(t2, n2) {
          ut([$, et, function() {
            return [at, Mt, jt];
          }], this, bt.call(this, t2, n2), (function(t3) {
            var n3 = new jt(t3.data);
            onmessage = at(n3);
          }), 11, 0);
        };
      })();
      function Pt(t2, n2, r2) {
        return r2 || (r2 = n2, n2 = {}), "function" != typeof r2 && I(7), st(t2, n2, [$, et, function() {
          return [Bt];
        }], (function(t3) {
          return it(Bt(t3.data[0], ot(t3.data[1])));
        }), 5, r2);
      }
      function Bt(t2, n2) {
        return U(t2.subarray(mt(t2, n2 && n2.dictionary), -4), { i: 2 }, n2 && n2.out, n2 && n2.dictionary);
      }
      _e.AsyncUnzlib = Nt, _e.unzlib = Pt, _e.unzlibSync = Bt;
      var Yt = (function() {
        function t2(t3, n2) {
          this.o = bt.call(this, t3, n2) || {}, this.G = Ft, this.I = Mt, this.Z = jt;
        }
        return t2.prototype.i = function() {
          var t3 = this;
          this.s.ondata = function(n2, r2) {
            t3.ondata(n2, r2);
          };
        }, t2.prototype.push = function(t3, r2) {
          if (this.ondata || I(5), this.s) this.s.push(t3, r2);
          else {
            if (this.p && this.p.length) {
              var e2 = new n(this.p.length + t3.length);
              e2.set(this.p), e2.set(t3, this.p.length);
            } else this.p = t3;
            this.p.length > 2 && (this.s = 31 == this.p[0] && 139 == this.p[1] && 8 == this.p[2] ? new this.G(this.o) : 8 != (15 & this.p[0]) || this.p[0] >> 4 > 7 || (this.p[0] << 8 | this.p[1]) % 31 ? new this.I(this.o) : new this.Z(this.o), this.i(), this.s.push(this.p, r2), this.p = null);
          }
        }, t2;
      })();
      _e.Decompress = Yt;
      var Jt = (function() {
        function t2(t3, n2) {
          Yt.call(this, t3, n2), this.queuedSize = 0, this.G = Et, this.I = St, this.Z = Nt;
        }
        return t2.prototype.i = function() {
          var t3 = this;
          this.s.ondata = function(n2, r2, e2) {
            t3.ondata(n2, r2, e2);
          }, this.s.ondrain = function(n2) {
            t3.queuedSize -= n2, t3.ondrain && t3.ondrain(n2);
          };
        }, t2.prototype.push = function(t3, n2) {
          this.queuedSize += t3.length, Yt.prototype.push.call(this, t3, n2);
        }, t2;
      })();
      function Kt(t2, n2, r2) {
        return r2 || (r2 = n2, n2 = {}), "function" != typeof r2 && I(7), 31 == t2[0] && 139 == t2[1] && 8 == t2[2] ? Zt(t2, n2, r2) : 8 != (15 & t2[0]) || t2[0] >> 4 > 7 || (t2[0] << 8 | t2[1]) % 31 ? At(t2, n2, r2) : Pt(t2, n2, r2);
      }
      function Qt(t2, n2) {
        return 31 == t2[0] && 139 == t2[1] && 8 == t2[2] ? qt(t2, n2) : 8 != (15 & t2[0]) || t2[0] >> 4 > 7 || (t2[0] << 8 | t2[1]) % 31 ? Tt(t2, n2) : Bt(t2, n2);
      }
      _e.AsyncDecompress = Jt, _e.decompress = Kt, _e.decompressSync = Qt;
      var Rt = function(t2, r2, e2, i2) {
        for (var o2 in t2) {
          var s2 = t2[o2], a2 = r2 + o2, u2 = i2;
          Array.isArray(s2) && (u2 = Q(i2, s2[1]), s2 = s2[0]), s2 instanceof n ? e2[a2] = [s2, u2] : (e2[a2 += "/"] = [new n(0), u2], Rt(s2, a2, e2, i2));
        }
      }, Vt = "undefined" != typeof TextEncoder && new TextEncoder(), Wt = "undefined" != typeof TextDecoder && new TextDecoder(), Xt = 0;
      try {
        Wt.decode(N, { stream: true }), Xt = 1;
      } catch (t2) {
      }
      var $t = function(t2) {
        for (var n2 = "", r2 = 0; ; ) {
          var e2 = t2[r2++], i2 = (e2 > 127) + (e2 > 223) + (e2 > 239);
          if (r2 + i2 > t2.length) return { s: n2, r: D(t2, r2 - 1) };
          i2 ? 3 == i2 ? (e2 = ((15 & e2) << 18 | (63 & t2[r2++]) << 12 | (63 & t2[r2++]) << 6 | 63 & t2[r2++]) - 65536, n2 += String.fromCharCode(55296 | e2 >> 10, 56320 | 1023 & e2)) : n2 += String.fromCharCode(1 & i2 ? (31 & e2) << 6 | 63 & t2[r2++] : (15 & e2) << 12 | (63 & t2[r2++]) << 6 | 63 & t2[r2++]) : n2 += String.fromCharCode(e2);
        }
      }, _t = (function() {
        function t2(t3) {
          this.ondata = t3, Xt ? this.t = new TextDecoder() : this.p = N;
        }
        return t2.prototype.push = function(t3, r2) {
          if (this.ondata || I(5), r2 = !!r2, this.t) return this.ondata(this.t.decode(t3, { stream: true }), r2), void (r2 && (this.t.decode().length && I(8), this.t = null));
          this.p || I(4);
          var e2 = new n(this.p.length + t3.length);
          e2.set(this.p), e2.set(t3, this.p.length);
          var i2 = $t(e2), o2 = i2.s, s2 = i2.r;
          r2 ? (s2.length && I(8), this.p = null) : this.p = s2, this.ondata(o2, r2);
        }, t2;
      })();
      _e.DecodeUTF8 = _t;
      var tn = (function() {
        function t2(t3) {
          this.ondata = t3;
        }
        return t2.prototype.push = function(t3, n2) {
          this.ondata || I(5), this.d && I(4), this.ondata(nn(t3), this.d = n2 || false);
        }, t2;
      })();
      function nn(t2, r2) {
        if (r2) {
          for (var e2 = new n(t2.length), i2 = 0; i2 < t2.length; ++i2) e2[i2] = t2.charCodeAt(i2);
          return e2;
        }
        if (Vt) return Vt.encode(t2);
        var o2 = t2.length, s2 = new n(t2.length + (t2.length >> 1)), a2 = 0, u2 = function(t3) {
          s2[a2++] = t3;
        };
        for (i2 = 0; i2 < o2; ++i2) {
          if (a2 + 5 > s2.length) {
            var h2 = new n(a2 + 8 + (o2 - i2 << 1));
            h2.set(s2), s2 = h2;
          }
          var f2 = t2.charCodeAt(i2);
          f2 < 128 || r2 ? u2(f2) : f2 < 2048 ? (u2(192 | f2 >> 6), u2(128 | 63 & f2)) : f2 > 55295 && f2 < 57344 ? (u2(240 | (f2 = 65536 + (1047552 & f2) | 1023 & t2.charCodeAt(++i2)) >> 18), u2(128 | f2 >> 12 & 63), u2(128 | f2 >> 6 & 63), u2(128 | 63 & f2)) : (u2(224 | f2 >> 12), u2(128 | f2 >> 6 & 63), u2(128 | 63 & f2));
        }
        return D(s2, 0, a2);
      }
      function rn(t2, n2) {
        if (n2) {
          for (var r2 = "", e2 = 0; e2 < t2.length; e2 += 16384) r2 += String.fromCharCode.apply(null, t2.subarray(e2, e2 + 16384));
          return r2;
        }
        if (Wt) return Wt.decode(t2);
        var i2 = $t(t2), o2 = i2.s;
        return (r2 = i2.r).length && I(8), o2;
      }
      _e.EncodeUTF8 = tn, _e.strToU8 = nn, _e.strFromU8 = rn;
      var en = function(t2) {
        return 1 == t2 ? 3 : t2 < 6 ? 2 : 9 == t2 ? 1 : 0;
      }, on = function(t2, n2) {
        return n2 + 30 + ht(t2, n2 + 26) + ht(t2, n2 + 28);
      }, sn = function(t2, n2, r2) {
        var e2 = ht(t2, n2 + 28), i2 = rn(t2.subarray(n2 + 46, n2 + 46 + e2), !(2048 & ht(t2, n2 + 8))), o2 = n2 + 46 + e2, s2 = ft(t2, n2 + 20), a2 = r2 && 4294967295 == s2 ? an(t2, o2) : [s2, ft(t2, n2 + 24), ft(t2, n2 + 42)], u2 = a2[0], h2 = a2[1], f2 = a2[2];
        return [ht(t2, n2 + 10), u2, h2, i2, o2 + ht(t2, n2 + 30) + ht(t2, n2 + 32), f2];
      }, an = function(t2, n2) {
        for (; 1 != ht(t2, n2); n2 += 4 + ht(t2, n2 + 2)) ;
        return [lt(t2, n2 + 12), lt(t2, n2 + 4), lt(t2, n2 + 20)];
      }, un = function(t2) {
        var n2 = 0;
        if (t2) for (var r2 in t2) {
          var e2 = t2[r2].length;
          e2 > 65535 && I(9), n2 += e2 + 4;
        }
        return n2;
      }, hn = function(t2, n2, r2, e2, i2, o2, s2, a2) {
        var u2 = e2.length, h2 = r2.extra, f2 = a2 && a2.length, l2 = un(h2);
        ct(t2, n2, null != s2 ? 33639248 : 67324752), n2 += 4, null != s2 && (t2[n2++] = 20, t2[n2++] = r2.os), t2[n2] = 20, n2 += 2, t2[n2++] = r2.flag << 1 | (o2 < 0 && 8), t2[n2++] = i2 && 8, t2[n2++] = 255 & r2.compression, t2[n2++] = r2.compression >> 8;
        var c2 = new Date(null == r2.mtime ? Date.now() : r2.mtime), p2 = c2.getFullYear() - 1980;
        if ((p2 < 0 || p2 > 119) && I(10), ct(t2, n2, p2 << 25 | c2.getMonth() + 1 << 21 | c2.getDate() << 16 | c2.getHours() << 11 | c2.getMinutes() << 5 | c2.getSeconds() >> 1), n2 += 4, -1 != o2 && (ct(t2, n2, r2.crc), ct(t2, n2 + 4, o2 < 0 ? -o2 - 2 : o2), ct(t2, n2 + 8, r2.size)), ct(t2, n2 + 12, u2), ct(t2, n2 + 14, l2), n2 += 16, null != s2 && (ct(t2, n2, f2), ct(t2, n2 + 6, r2.attrs), ct(t2, n2 + 10, s2), n2 += 14), t2.set(e2, n2), n2 += u2, l2) for (var v2 in h2) {
          var d2 = h2[v2], g2 = d2.length;
          ct(t2, n2, +v2), ct(t2, n2 + 2, g2), t2.set(d2, n2 + 4), n2 += 4 + g2;
        }
        return f2 && (t2.set(a2, n2), n2 += f2), n2;
      }, fn = function(t2, n2, r2, e2, i2) {
        ct(t2, n2, 101010256), ct(t2, n2 + 8, r2), ct(t2, n2 + 10, r2), ct(t2, n2 + 12, e2), ct(t2, n2 + 16, i2);
      }, ln = (function() {
        function t2(t3) {
          this.filename = t3, this.c = Y(), this.size = 0, this.compression = 0;
        }
        return t2.prototype.process = function(t3, n2) {
          this.ondata(null, t3, n2);
        }, t2.prototype.push = function(t3, n2) {
          this.ondata || I(5), this.c.p(t3), this.size += t3.length, n2 && (this.crc = this.c.d()), this.process(t3, n2 || false);
        }, t2;
      })();
      _e.ZipPassThrough = ln;
      var cn = (function() {
        function t2(t3, n2) {
          var r2 = this;
          n2 || (n2 = {}), ln.call(this, t3), this.d = new wt(n2, (function(t4, n3) {
            r2.ondata(null, t4, n3);
          })), this.compression = 8, this.flag = en(n2.level);
        }
        return t2.prototype.process = function(t3, n2) {
          try {
            this.d.push(t3, n2);
          } catch (t4) {
            this.ondata(t4, null, n2);
          }
        }, t2.prototype.push = function(t3, n2) {
          ln.prototype.push.call(this, t3, n2);
        }, t2;
      })();
      _e.ZipDeflate = cn;
      var pn = (function() {
        function t2(t3, n2) {
          var r2 = this;
          n2 || (n2 = {}), ln.call(this, t3), this.d = new xt(n2, (function(t4, n3, e2) {
            r2.ondata(t4, n3, e2);
          })), this.compression = 8, this.flag = en(n2.level), this.terminate = this.d.terminate;
        }
        return t2.prototype.process = function(t3, n2) {
          this.d.push(t3, n2);
        }, t2.prototype.push = function(t3, n2) {
          ln.prototype.push.call(this, t3, n2);
        }, t2;
      })();
      _e.AsyncZipDeflate = pn;
      var vn = (function() {
        function t2(t3) {
          this.ondata = t3, this.u = [], this.d = 1;
        }
        return t2.prototype.add = function(t3) {
          var r2 = this;
          if (this.ondata || I(5), 2 & this.d) this.ondata(I(4 + 8 * (1 & this.d), 0, 1), null, false);
          else {
            var e2 = nn(t3.filename), i2 = e2.length, o2 = t3.comment, s2 = o2 && nn(o2), a2 = i2 != t3.filename.length || s2 && o2.length != s2.length, u2 = i2 + un(t3.extra) + 30;
            i2 > 65535 && this.ondata(I(11, 0, 1), null, false);
            var h2 = new n(u2);
            hn(h2, 0, t3, e2, a2, -1);
            var f2 = [h2], l2 = function() {
              for (var t4 = 0, n2 = f2; t4 < n2.length; t4++) r2.ondata(null, n2[t4], false);
              f2 = [];
            }, c2 = this.d;
            this.d = 0;
            var p2 = this.u.length, v2 = Q(t3, { f: e2, u: a2, o: s2, t: function() {
              t3.terminate && t3.terminate();
            }, r: function() {
              if (l2(), c2) {
                var t4 = r2.u[p2 + 1];
                t4 ? t4.r() : r2.d = 1;
              }
              c2 = 1;
            } }), d2 = 0;
            t3.ondata = function(e3, i3, o3) {
              if (e3) r2.ondata(e3, i3, o3), r2.terminate();
              else if (d2 += i3.length, f2.push(i3), o3) {
                var s3 = new n(16);
                ct(s3, 0, 134695760), ct(s3, 4, t3.crc), ct(s3, 8, d2), ct(s3, 12, t3.size), f2.push(s3), v2.c = d2, v2.b = u2 + d2 + 16, v2.crc = t3.crc, v2.size = t3.size, c2 && v2.r(), c2 = 1;
              } else c2 && l2();
            }, this.u.push(v2);
          }
        }, t2.prototype.end = function() {
          var t3 = this;
          2 & this.d ? this.ondata(I(4 + 8 * (1 & this.d), 0, 1), null, true) : (this.d ? this.e() : this.u.push({ r: function() {
            1 & t3.d && (t3.u.splice(-1, 1), t3.e());
          }, t: function() {
          } }), this.d = 3);
        }, t2.prototype.e = function() {
          for (var t3 = 0, r2 = 0, e2 = 0, i2 = 0, o2 = this.u; i2 < o2.length; i2++) e2 += 46 + (h2 = o2[i2]).f.length + un(h2.extra) + (h2.o ? h2.o.length : 0);
          for (var s2 = new n(e2 + 22), a2 = 0, u2 = this.u; a2 < u2.length; a2++) {
            var h2;
            hn(s2, t3, h2 = u2[a2], h2.f, h2.u, -h2.c - 2, r2, h2.o), t3 += 46 + h2.f.length + un(h2.extra) + (h2.o ? h2.o.length : 0), r2 += h2.b;
          }
          fn(s2, t3, this.u.length, e2, r2), this.ondata(null, s2, true), this.d = 2;
        }, t2.prototype.terminate = function() {
          for (var t3 = 0, n2 = this.u; t3 < n2.length; t3++) n2[t3].t();
          this.d = 2;
        }, t2;
      })();
      function dn(t2, r2, e2) {
        e2 || (e2 = r2, r2 = {}), "function" != typeof e2 && I(7);
        var i2 = {};
        Rt(t2, "", i2, r2);
        var o2 = Object.keys(i2), s2 = o2.length, a2 = 0, u2 = 0, h2 = s2, f2 = Array(s2), l2 = [], c2 = function() {
          for (var t3 = 0; t3 < l2.length; ++t3) l2[t3]();
        }, p2 = function(t3, n2) {
          xn((function() {
            e2(t3, n2);
          }));
        };
        xn((function() {
          p2 = e2;
        }));
        var v2 = function() {
          var t3 = new n(u2 + 22), r3 = a2, e3 = u2 - a2;
          u2 = 0;
          for (var i3 = 0; i3 < h2; ++i3) {
            var o3 = f2[i3];
            try {
              var s3 = o3.c.length;
              hn(t3, u2, o3, o3.f, o3.u, s3);
              var l3 = 30 + o3.f.length + un(o3.extra), c3 = u2 + l3;
              t3.set(o3.c, c3), hn(t3, a2, o3, o3.f, o3.u, s3, u2, o3.m), a2 += 16 + l3 + (o3.m ? o3.m.length : 0), u2 = c3 + s3;
            } catch (t4) {
              return p2(t4, null);
            }
          }
          fn(t3, a2, f2.length, e3, r3), p2(null, t3);
        };
        s2 || v2();
        for (var d2 = function(t3) {
          var n2 = o2[t3], r3 = i2[n2], e3 = r3[0], h3 = r3[1], d3 = Y(), g3 = e3.length;
          d3.p(e3);
          var y2 = nn(n2), m2 = y2.length, b2 = h3.comment, w2 = b2 && nn(b2), x2 = w2 && w2.length, z2 = un(h3.extra), k2 = 0 == h3.level ? 0 : 8, M2 = function(r4, e4) {
            if (r4) c2(), p2(r4, null);
            else {
              var i3 = e4.length;
              f2[t3] = Q(h3, { size: g3, crc: d3.d(), c: e4, f: y2, m: w2, u: m2 != n2.length || w2 && b2.length != x2, compression: k2 }), a2 += 30 + m2 + z2 + i3, u2 += 76 + 2 * (m2 + z2) + (x2 || 0) + i3, --s2 || v2();
            }
          };
          if (m2 > 65535 && M2(I(11, 0, 1), null), k2) if (g3 < 16e4) try {
            M2(null, kt(e3, h3));
          } catch (t4) {
            M2(t4, null);
          }
          else l2.push(zt(e3, h3, M2));
          else M2(null, e3);
        }, g2 = 0; g2 < h2; ++g2) d2(g2);
        return c2;
      }
      function gn(t2, r2) {
        r2 || (r2 = {});
        var e2 = {}, i2 = [];
        Rt(t2, "", e2, r2);
        var o2 = 0, s2 = 0;
        for (var a2 in e2) {
          var u2 = e2[a2], h2 = u2[0], f2 = u2[1], l2 = 0 == f2.level ? 0 : 8, c2 = (M2 = nn(a2)).length, p2 = f2.comment, v2 = p2 && nn(p2), d2 = v2 && v2.length, g2 = un(f2.extra);
          c2 > 65535 && I(11);
          var y2 = l2 ? kt(h2, f2) : h2, m2 = y2.length, b2 = Y();
          b2.p(h2), i2.push(Q(f2, { size: h2.length, crc: b2.d(), c: y2, f: M2, m: v2, u: c2 != a2.length || v2 && p2.length != d2, o: o2, compression: l2 })), o2 += 30 + c2 + g2 + m2, s2 += 76 + 2 * (c2 + g2) + (d2 || 0) + m2;
        }
        for (var w2 = new n(s2 + 22), x2 = o2, z2 = s2 - o2, k2 = 0; k2 < i2.length; ++k2) {
          var M2;
          hn(w2, (M2 = i2[k2]).o, M2, M2.f, M2.u, M2.c.length);
          var S2 = 30 + M2.f.length + un(M2.extra);
          w2.set(M2.c, M2.o + S2), hn(w2, o2, M2, M2.f, M2.u, M2.c.length, M2.o, M2.m), o2 += 16 + S2 + (M2.m ? M2.m.length : 0);
        }
        return fn(w2, o2, i2.length, z2, x2), w2;
      }
      _e.Zip = vn, _e.zip = dn, _e.zipSync = gn;
      var yn = (function() {
        function t2() {
        }
        return t2.prototype.push = function(t3, n2) {
          this.ondata(null, t3, n2);
        }, t2.compression = 0, t2;
      })();
      _e.UnzipPassThrough = yn;
      var mn = (function() {
        function t2() {
          var t3 = this;
          this.i = new Mt((function(n2, r2) {
            t3.ondata(null, n2, r2);
          }));
        }
        return t2.prototype.push = function(t3, n2) {
          try {
            this.i.push(t3, n2);
          } catch (t4) {
            this.ondata(t4, null, n2);
          }
        }, t2.compression = 8, t2;
      })();
      _e.UnzipInflate = mn;
      var bn = (function() {
        function t2(t3, n2) {
          var r2 = this;
          n2 < 32e4 ? this.i = new Mt((function(t4, n3) {
            r2.ondata(null, t4, n3);
          })) : (this.i = new St((function(t4, n3, e2) {
            r2.ondata(t4, n3, e2);
          })), this.terminate = this.i.terminate);
        }
        return t2.prototype.push = function(t3, n2) {
          this.i.terminate && (t3 = D(t3, 0)), this.i.push(t3, n2);
        }, t2.compression = 8, t2;
      })();
      _e.AsyncUnzipInflate = bn;
      var wn = (function() {
        function t2(t3) {
          this.onfile = t3, this.k = [], this.o = { 0: yn }, this.p = N;
        }
        return t2.prototype.push = function(t3, r2) {
          var e2 = this;
          if (this.onfile || I(5), this.p || I(4), this.c > 0) {
            var i2 = Math.min(this.c, t3.length), o2 = t3.subarray(0, i2);
            if (this.c -= i2, this.d ? this.d.push(o2, !this.c) : this.k[0].push(o2), (t3 = t3.subarray(i2)).length) return this.push(t3, r2);
          } else {
            var s2 = 0, a2 = 0, u2 = void 0, h2 = void 0;
            this.p.length ? t3.length ? ((h2 = new n(this.p.length + t3.length)).set(this.p), h2.set(t3, this.p.length)) : h2 = this.p : h2 = t3;
            for (var f2 = h2.length, l2 = this.c, c2 = l2 && this.d, p2 = function() {
              var t4, n2 = ft(h2, a2);
              if (67324752 == n2) {
                s2 = 1, u2 = a2, v2.d = null, v2.c = 0;
                var r3 = ht(h2, a2 + 6), i3 = ht(h2, a2 + 8), o3 = 2048 & r3, c3 = 8 & r3, p3 = ht(h2, a2 + 26), d3 = ht(h2, a2 + 28);
                if (f2 > a2 + 30 + p3 + d3) {
                  var g2 = [];
                  v2.k.unshift(g2), s2 = 2;
                  var y2, m2 = ft(h2, a2 + 18), b2 = ft(h2, a2 + 22), w2 = rn(h2.subarray(a2 + 30, a2 += 30 + p3), !o3);
                  4294967295 == m2 ? (t4 = c3 ? [-2] : an(h2, a2), m2 = t4[0], b2 = t4[1]) : c3 && (m2 = -1), a2 += d3, v2.c = m2;
                  var x2 = { name: w2, compression: i3, start: function() {
                    if (x2.ondata || I(5), m2) {
                      var t5 = e2.o[i3];
                      t5 || x2.ondata(I(14, "unknown compression type " + i3, 1), null, false), (y2 = m2 < 0 ? new t5(w2) : new t5(w2, m2, b2)).ondata = function(t6, n4, r5) {
                        x2.ondata(t6, n4, r5);
                      };
                      for (var n3 = 0, r4 = g2; n3 < r4.length; n3++) y2.push(r4[n3], false);
                      e2.k[0] == g2 && e2.c ? e2.d = y2 : y2.push(N, true);
                    } else x2.ondata(null, N, true);
                  }, terminate: function() {
                    y2 && y2.terminate && y2.terminate();
                  } };
                  m2 >= 0 && (x2.size = m2, x2.originalSize = b2), v2.onfile(x2);
                }
                return "break";
              }
              if (l2) {
                if (134695760 == n2) return u2 = a2 += 12 + (-2 == l2 && 8), s2 = 3, v2.c = 0, "break";
                if (33639248 == n2) return u2 = a2 -= 4, s2 = 3, v2.c = 0, "break";
              }
            }, v2 = this; a2 < f2 - 4 && "break" !== p2(); ++a2) ;
            if (this.p = N, l2 < 0) {
              var d2 = h2.subarray(0, s2 ? u2 - 12 - (-2 == l2 && 8) - (134695760 == ft(h2, u2 - 16) && 4) : a2);
              c2 ? c2.push(d2, !!s2) : this.k[+(2 == s2)].push(d2);
            }
            if (2 & s2) return this.push(h2.subarray(a2), r2);
            this.p = h2.subarray(a2);
          }
          r2 && (this.c && I(13), this.p = null);
        }, t2.prototype.register = function(t3) {
          this.o[t3.compression] = t3;
        }, t2;
      })();
      _e.Unzip = wn;
      var xn = "function" == typeof queueMicrotask ? queueMicrotask : "function" == typeof setTimeout ? setTimeout : function(t2) {
        t2();
      };
      function zn(t2, r2, e2) {
        e2 || (e2 = r2, r2 = {}), "function" != typeof e2 && I(7);
        var i2 = [], o2 = function() {
          for (var t3 = 0; t3 < i2.length; ++t3) i2[t3]();
        }, s2 = {}, a2 = function(t3, n2) {
          xn((function() {
            e2(t3, n2);
          }));
        };
        xn((function() {
          a2 = e2;
        }));
        for (var u2 = t2.length - 22; 101010256 != ft(t2, u2); --u2) if (!u2 || t2.length - u2 > 65558) return a2(I(13, 0, 1), null), o2;
        var h2 = ht(t2, u2 + 8);
        if (h2) {
          var f2 = h2, l2 = ft(t2, u2 + 16), c2 = 4294967295 == l2 || 65535 == f2;
          if (c2) {
            var p2 = ft(t2, u2 - 12);
            (c2 = 101075792 == ft(t2, p2)) && (f2 = h2 = ft(t2, p2 + 32), l2 = ft(t2, p2 + 48));
          }
          for (var v2 = r2 && r2.filter, d2 = function(r3) {
            var e3 = sn(t2, l2, c2), u3 = e3[0], f3 = e3[1], p3 = e3[2], d3 = e3[3], g3 = e3[4], y2 = on(t2, e3[5]);
            l2 = g3;
            var m2 = function(t3, n2) {
              t3 ? (o2(), a2(t3, null)) : (n2 && (s2[d3] = n2), --h2 || a2(null, s2));
            };
            if (!v2 || v2({ name: d3, size: f3, originalSize: p3, compression: u3 })) if (u3) if (8 == u3) {
              var b2 = t2.subarray(y2, y2 + f3);
              if (p3 < 524288 || f3 > 0.8 * p3) try {
                m2(null, Tt(b2, { out: new n(p3) }));
              } catch (t3) {
                m2(t3, null);
              }
              else i2.push(At(b2, { size: p3 }, m2));
            } else m2(I(14, "unknown compression type " + u3, 1), null);
            else m2(null, D(t2, y2, y2 + f3));
            else m2(null, null);
          }, g2 = 0; g2 < f2; ++g2) d2();
        } else a2(null, {});
        return o2;
      }
      function kn(t2, r2) {
        for (var e2 = {}, i2 = t2.length - 22; 101010256 != ft(t2, i2); --i2) (!i2 || t2.length - i2 > 65558) && I(13);
        var o2 = ht(t2, i2 + 8);
        if (!o2) return {};
        var s2 = ft(t2, i2 + 16), a2 = 4294967295 == s2 || 65535 == o2;
        if (a2) {
          var u2 = ft(t2, i2 - 12);
          (a2 = 101075792 == ft(t2, u2)) && (o2 = ft(t2, u2 + 32), s2 = ft(t2, u2 + 48));
        }
        for (var h2 = r2 && r2.filter, f2 = 0; f2 < o2; ++f2) {
          var l2 = sn(t2, s2, a2), c2 = l2[0], p2 = l2[1], v2 = l2[2], d2 = l2[3], g2 = l2[4], y2 = on(t2, l2[5]);
          s2 = g2, h2 && !h2({ name: d2, size: p2, originalSize: v2, compression: c2 }) || (c2 ? 8 == c2 ? e2[d2] = Tt(t2.subarray(y2, y2 + p2), { out: new n(v2) }) : I(14, "unknown compression type " + c2) : e2[d2] = D(t2, y2, y2 + p2));
        }
        return e2;
      }
      _e.unzip = zn, _e.unzipSync = kn;
      return _e;
    });
    ;
    const RPLCodec = module.exports;
    ;
    (() => {
      "use strict";
      const marker = "<!--RPLZ238:", maxBytes = 16 * 1024 * 1024;
      const codec = RPLCodec, utf = new TextEncoder(), decode = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
      const info = (s) => typeof s === "string" && s.startsWith(marker) && /^<!--RPLZ238:(\d{1,8}):(\d{1,8}):/.exec(s);
      const size = (s) => Number(info(s)?.[1]) || s?.length || 0;
      function expand(s) {
        const m = info(s);
        if (!m) return s;
        const n = Number(m[2]);
        if (!n || n > maxBytes || !s.endsWith("-->")) throw Error("\u9762\u677F\u5FEB\u7167\u957F\u5EA6\u5F02\u5E38");
        const packed = codec.strToU8(atob(s.slice(m[0].length, -3)), true);
        const data = codec.unzlibSync(packed, { out: new Uint8Array(n) });
        let a = 1, b = 0;
        for (let i = 0; i < data.length; i++) {
          a = (a + data[i]) % 65521;
          b = (b + a) % 65521;
        }
        if (data.length !== n || new DataView(packed.buffer, packed.byteOffset, packed.length).getUint32(packed.length - 4) !== (b << 16 | a) >>> 0) throw Error("\u5FEB\u7167\u6821\u9A8C\u5931\u8D25");
        const html = decode.decode(data);
        if (html.length !== Number(m[1])) throw Error("\u9762\u677F\u957F\u5EA6\u4E0D\u7B26");
        return html;
      }
      function pack(s) {
        if (typeof s !== "string" || s.length < 24576 || s.length > maxBytes || info(s)) return s;
        const bytes = utf.encode(s);
        if (bytes.length > maxBytes) return s;
        const z = codec.zlibSync(bytes, { level: 2 });
        if (z.length * 1.5 >= s.length) return s;
        const out = marker + s.length + ":" + bytes.length + ":" + btoa(codec.strFromU8(z, true)) + "-->";
        return expand(out) === s ? out : s;
      }
      function mapMessage(msg, fn) {
        const b = msg?.uiTemplateBlocks;
        if (!b || Array.isArray(b) || typeof b !== "object") return msg;
        let copy;
        for (const side of ["top", "bottom"]) if (Array.isArray(b[side])) {
          const mapped = b[side].map(fn);
          if (mapped.some((v, i) => v !== b[side][i])) {
            copy ||= { ...b };
            copy[side] = mapped;
          }
        }
        return copy ? { ...msg, uiTemplateBlocks: copy } : msg;
      }
      const shrink = (msg) => mapMessage(msg, pack), restore = (msg) => mapMessage(msg, expand);
      self.RPLarge = Object.freeze({ shrink });
    })();
  })();
  var paused = false;
  var resume;
  var running = false;
  var wait = async () => {
    while (paused) await new Promise((resolve) => {
      resume = resolve;
    });
  };
  self.onmessage = async ({ data }) => {
    if (data.type === "pause") {
      paused = true;
      return;
    }
    if (data.type === "resume") {
      paused = false;
      resume?.();
      return;
    }
    if (data.type !== "import" || running) return;
    running = true;
    const MB2 = 1048576;
    const UNIT_CAP = 128 * MB2;
    const base = profile(data.profile);
    const asked = data.limits || {};
    const limits = {
      ...base,
      unitBytes: Math.min(UNIT_CAP, Math.max(base.unitBytes, Number(asked.unitBytes) || 0)),
      chunkBytes: Math.max(base.chunkBytes, Math.min(4 * MB2, Number(asked.chunkBytes) || 0)),
      collectionBytes: Math.max(base.collectionBytes, Number(asked.collectionBytes) || 0)
    };
    const survey = !!data.survey;
    const quick = data.mode === "quick";
    const selective = !quick && !survey && (data.selective === true || data.pick != null || data.ranges != null || "includeMoments" in data || "expectedMoments" in data);
    const includeMoments = !quick && !selective || data.includeMoments === true;
    const pick = selective ? data.pick : null;
    const ranges = selective && Array.isArray(data.ranges) && data.ranges.length && data.file ? data.ranges : null;
    const session = {
      id: data.id,
      name: data.file?.name || data.name,
      state: "reading",
      bytes: data.file?.size || data.bytes || 0,
      read: 0,
      unitBytes: limits.unitBytes
    };
    let db, timer, lastNotice = 0, phase = survey ? "\u6E05\u70B9\u5BFC\u5165\u5185\u5BB9" : "\u5206\u5757\u8BFB\u53D6\u4E0E\u6821\u9A8C";
    let postedStamp = "";
    const progress = (nextPhase) => {
      if (nextPhase) phase = nextPhase;
      if (!nextPhase && performance.now() - lastNotice < 200) return;
      lastNotice = performance.now();
      const stamp = session.read + "|" + phase;
      if (!nextPhase && stamp === postedStamp) return;
      postedStamp = stamp;
      postMessage({ type: "progress", read: session.read, bytes: session.bytes, phase });
    };
    const heartbeat = setInterval(() => progress(), 1e3);
    const readWithTimeout = (promise) => Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("\u8BFB\u53D6\u6587\u4EF6\u8D85\u65F6\uFF0C\u8BF7\u5C06\u5907\u4EFD\u4FDD\u5B58\u5230\u8BBE\u5907\u672C\u5730\u540E\u91CD\u8BD5")), 3e4);
    })]).finally(() => clearTimeout(timer));
    const withTimeout = (promise, ms, message) => {
      let handle;
      return Promise.race([promise, new Promise((_, reject) => {
        handle = setTimeout(() => reject(new Error(message)), ms);
      })]).finally(() => clearTimeout(handle));
    };
    try {
      const invalid = () => new Error("\u5BFC\u5165\u6E05\u5355\u65E0\u6548\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9\u8981\u5BFC\u5165\u7684\u5185\u5BB9");
      if ("mode" in data && !quick) throw invalid();
      if (quick && ("survey" in data && data.survey !== false || "selective" in data || "pick" in data || "ranges" in data || "expectedMoments" in data || "includeMoments" in data && typeof data.includeMoments !== "boolean")) throw invalid();
      if ("expectedMoments" in data && (!selective || !includeMoments || !data.expectedMoments)) throw invalid();
      const allowed = selective ? /* @__PURE__ */ new Set() : null;
      if (selective) {
        if (!Array.isArray(pick) || !pick.length && !includeMoments) throw invalid();
        for (const key of pick) {
          if (typeof key !== "string" || !key) throw invalid();
          allowed.add(modernKey(key));
        }
      }
      if (ranges) session.bytes = ranges.reduce((sum, item) => sum + (item.end - item.start), 0);
      const momentsOnly = selective && !pick.length;
      const missing = selective ? new Set(allowed) : null;
      if (!survey) {
        if (quick) session.mode = "quick";
        Object.assign(session, { selective, includeMoments });
        db = await database();
        await saveSession(db, session);
      }
      const sink = survey ? null : new StagingSink(db, session.id);
      let moments = null;
      const emit = (item, key) => {
        if (item.kind === "companion") {
          const rank = momentsRank(item);
          if (rank < 0 || !includeMoments || moments && rank > moments.rank) return;
          if (!moments || rank < moments.rank) moments = { rank, bytes: 0, parts: 0 };
          moments.bytes += item.bytes;
          moments.parts++;
        } else {
          if (survey || momentsOnly) return;
          if (allowed && (item.key || key) && !allowed.has(modernKey(item.key || key))) return;
          if (missing && item.kind === "localStorage") missing.delete(modernKey(item.key));
        }
        if (item.kind === "unit" && key && modernKey(key).startsWith("rp_hub_chat_")) item.value = self.RPLarge.shrink(item.value);
        sink?.emit(item, key);
      };
      const parser = new BackupStreamDecoder({
        emit,
        maxUnitBytes: limits.unitBytes,
        allowProtection: survey || selective,
        pick,
        // 空 pick 在旧解码器中等同于全量。仅选手记时走清点路径跳过全部普通值。
        survey: survey || momentsOnly,
        allowMomentsOnly: quick && includeMoments
      });
      const chunks = async function* () {
        const file = data.file;
        if (ranges) {
          for (let i = 0; i < ranges.length; i++) {
            const start = ranges[i].start;
            let stop = ranges[i].end;
            while (i + 1 < ranges.length && ranges[i + 1].start === stop) stop = ranges[++i].end;
            for (let at = start; at < stop; at += limits.chunkBytes) {
              await wait();
              const end = Math.min(stop, at + limits.chunkBytes);
              yield new Uint8Array(await readWithTimeout(file.slice(at, end).arrayBuffer()));
            }
          }
          return;
        }
        if (data.stream) {
          const reader = data.stream.getReader();
          try {
            for (; ; ) {
              await wait();
              const item = await readWithTimeout(reader.read());
              if (item.done) break;
              yield item.value;
            }
          } finally {
            await reader.cancel().catch(() => {
            });
          }
          return;
        }
        for (let offset = 0; offset < file.size; offset += limits.chunkBytes) {
          await wait();
          yield new Uint8Array(await readWithTimeout(file.slice(offset, offset + limits.chunkBytes).arrayBuffer()));
        }
      };
      const startedAt = performance.now();
      let pendingBytes = 0;
      for await (const buffer of chunks()) {
        for (let start = 0; start < buffer.byteLength; ) {
          await wait();
          const block = buffer.subarray(start, start + limits.chunkBytes - pendingBytes);
          session.read += block.byteLength;
          parser.write(block);
          start += block.byteLength;
          pendingBytes += block.byteLength;
          if (pendingBytes >= limits.chunkBytes) {
            if (sink) await sink.flush();
            pendingBytes = 0;
            await new Promise((resolve) => setTimeout(resolve, 0));
          }
          progress();
        }
      }
      progress("\u89E3\u6790\u6536\u5C3E");
      const parsed = parser.end();
      const dataProtection = parsed.metadata.type === protectionType;
      if (survey) {
        const old = (parsed.skipped || []).filter((item) => shouldSkipEntryKey(item.key));
        let oldBytes = 0;
        for (const item of old) oldBytes += Math.max(0, Number(item.bytes) || 0);
        postMessage({
          type: "survey",
          bytes: session.read,
          items: parsed.items || [],
          moments,
          unitLimit: limits.unitBytes,
          dataProtection,
          legacy: old,
          legacyCount: old.length,
          legacyBytes: oldBytes,
          // [rphub 2.9.042] 把每条的字节区间一并交回去，下一趟就能只读勾选的那几条。
          spans: parsed.spans || [],
          entriesOpen: parsed.entriesOpen,
          entriesClose: parsed.entriesClose,
          indexed: !!parsed.indexed
        });
        return;
      }
      progress("\u6682\u5B58\u6536\u5C3E");
      await withTimeout(sink.flush(), 45e3, "\u5199\u5165\u6682\u5B58\u5E93\u8D85\u65F6\uFF08\u53EF\u80FD\u662F\u8BBE\u5907\u5B58\u50A8\u7A7A\u95F4\u4E0D\u8DB3\uFF09\uFF0C\u539F\u6570\u636E\u672A\u6539\u52A8");
      const stagedAt = performance.now();
      progress("\u6838\u5BF9\u89D2\u8272\u5361\u3001\u804A\u5929\u4E0E\u8BB0\u5FC6");
      const ticker = setInterval(() => progress(), 1e3);
      let stepNotice = 0;
      const stepProgress = (done, total) => {
        const now = performance.now();
        if (done !== total && now - stepNotice < 200) return;
        stepNotice = now;
        progress("\u6838\u5BF9\u6570\u636E " + done + " / " + total);
      };
      try {
        if (selective && includeMoments && !moments) throw new Error("\u6CA1\u6709\u8BFB\u5230\u9009\u4E2D\u7684\u540D\u573A\u9762\u624B\u8BB0\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9\u5907\u4EFD");
        if (data.expectedMoments && ["rank", "bytes", "parts"].some((field) => data.expectedMoments[field] !== moments[field]))
          throw new Error("\u540D\u573A\u9762\u624B\u8BB0\u4E0E\u6E05\u5355\u4E0D\u4E00\u81F4\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9\u5907\u4EFD");
        const source = parsed.source || "entries";
        Object.assign(
          session,
          await validate(db, session.id, source, wait, limits.collectionBytes, stepProgress),
          { source, state: "complete", moments, ...dataProtection ? { dataProtection } : {} }
        );
        if (quick && !session.plan.length && !moments) throw new Error("\u5907\u4EFD\u6CA1\u6709\u53EF\u7528\u7684\u4E3B\u5E93\u6761\u76EE");
        if (missing?.size) {
          for (const record of session.plan) missing.delete(record.key);
          if (missing.size) throw new Error("\u6CA1\u6709\u8BFB\u5230\u9009\u4E2D\u7684\u5B58\u50A8\u9879\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9\u5907\u4EFD\uFF1A" + missing.values().next().value);
        }
        if (moments) session.summary.hasMoments = true;
      } finally {
        clearInterval(ticker);
      }
      if (ranges) {
        const expect = ranges.filter((item) => item.entry).length;
        const got = (session.plan || []).filter((item) => item.source === "entries").length;
        if (expect && got !== expect)
          throw new Error("\u6309\u533A\u95F4\u8BFB\u53D6\u53EA\u5F97\u5230 " + got + " / " + expect + " \u6761\uFF0C\u539F\u6570\u636E\u672A\u6539\u52A8\uFF0C\u8BF7\u91CD\u65B0\u5BFC\u5165");
      }
      await saveSession(db, session);
      const timing = { stageMs: stagedAt - startedAt, validateMs: performance.now() - stagedAt };
      const legacy = (parsed.skipped || []).filter((item) => shouldSkipEntryKey(item.key));
      let legacyBytes = 0;
      for (const item of legacy) legacyBytes += Math.max(0, Number(item.bytes) || 0);
      postMessage({
        type: "complete",
        timing,
        ...quick ? { mode: "quick", includeMoments } : {},
        summary: session.summary,
        bytes: data.file?.size || session.read,
        read: session.read,
        ranged: !!ranges,
        skipped: parsed.skipped || [],
        legacy,
        legacyCount: legacy.length,
        legacyBytes,
        unitLimit: limits.unitBytes
      });
    } catch (error) {
      postMessage({
        type: "failed",
        read: session.read,
        bytes: session.bytes,
        message: formatStorageError(error),
        path: typeof error.path === "string" ? error.path : "",
        offset: typeof error.offset === "number" ? error.offset : 0,
        unitLimit: limits.unitBytes
      });
    } finally {
      clearInterval(heartbeat);
      db?.close();
      running = false;
    }
  };
  postMessage({ type: "ready" });
})();
/*! MIT License

Copyright (c) 2023 Arjun Barrett

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE. */
