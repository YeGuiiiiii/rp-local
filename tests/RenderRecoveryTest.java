package com.rphub.app;

public final class RenderRecoveryTest {
    public static void main(String[] args) {
        long[] times = {1000, 2000, 3000, 62000, 123000, 124000};
        long[] expected = {0, -1, -1, -1, 0, -1};
        for (int i = 0; i < times.length; i++) {
            if (RecoveryWindow.nextDelay(times[i]) != expected[i])
                throw new AssertionError("Wrong recovery delay at " + times[i]);
        }
        try {
            RecoveryWindow.class.getDeclaredMethod("reset").invoke(null);
        } catch (ReflectiveOperationException error) {
            throw new AssertionError("Manual retry must reset the crash streak", error);
        }
        if (RecoveryWindow.nextDelay(125000) != 0)
            throw new AssertionError("Manual retry should allow one fresh recovery attempt");
        System.out.println("Renderer recovery limits automatic retries and allows manual retry.");
    }
}
