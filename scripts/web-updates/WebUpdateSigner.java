import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.PrivateKey;
import java.security.Signature;
import java.util.Arrays;
import java.util.Base64;
import java.util.HexFormat;

/** Offline signer: the key must match the already verified official base APK. */
final class WebUpdateSigner {
    public static void main(String[] args) throws Exception {
        if (args.length != 3) throw new IllegalArgumentException("Expected PKCS12, alias and APK certificate SHA-256");
        String password = System.getenv("RPHUB_WEB_SIGN_PASS");
        if (password == null || password.isEmpty()) throw new IllegalArgumentException("Missing signing password");
        char[] secret = password.toCharArray();
        try {
            KeyStore store = KeyStore.getInstance("PKCS12");
            try (var in = Files.newInputStream(Path.of(args[0]))) { store.load(in, secret); }
            var cert = store.getCertificate(args[1]);
            if (cert == null || !HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(cert.getEncoded())).equals(args[2]))
                throw new IllegalArgumentException("Signing key does not match the base APK certificate");
            var key = (PrivateKey) store.getKey(args[1], secret);
            var payload = System.in.readNBytes(16385);
            if (key == null || payload.length == 0 || payload.length > 16384) throw new IllegalArgumentException("Invalid signing input");
            Signature signer = Signature.getInstance("SHA256withRSA");
            signer.initSign(key);
            signer.update(payload);
            System.out.print(Base64.getEncoder().encodeToString(signer.sign()));
        } finally { Arrays.fill(secret, '\0'); }
    }
}
