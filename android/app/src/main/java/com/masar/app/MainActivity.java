package com.masar.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        NativePrayerScheduler.createTakbirChannel(this);
        registerPlugin(MasarSettingsPlugin.class);
        registerPlugin(MasarUpdatePlugin.class);
    }
}
