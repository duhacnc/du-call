package com.duhacnc.duvideo

import android.app.Application

class VideoApp : Application() {
    override fun onCreate() {
        super.onCreate()
        Downloads.load(this)
        Engine.init(this)
    }
}
