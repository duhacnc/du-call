package com.shiptonghop.app;

import android.Manifest;
import android.database.Cursor;
import android.provider.ContactsContract;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(
    name = "ShipContacts",
    permissions = {@Permission(strings = {Manifest.permission.READ_CONTACTS}, alias = "contacts")}
)
public class ShipContactsPlugin extends Plugin {

    @PluginMethod
    public void loadAll(PluginCall call) {
        if (getPermissionState("contacts") != PermissionState.GRANTED) {
            requestPermissionForAlias("contacts", call, "contactsPermCallback");
            return;
        }
        read(call);
    }

    @PermissionCallback
    private void contactsPermCallback(PluginCall call) {
        if (getPermissionState("contacts") == PermissionState.GRANTED) {
            read(call);
        } else {
            call.reject("Chưa được cấp quyền danh bạ");
        }
    }

    private void read(PluginCall call) {
        JSArray arr = new JSArray();
        try (Cursor c = getContext().getContentResolver().query(
                ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                new String[]{
                    ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                    ContactsContract.CommonDataKinds.Phone.NUMBER},
                null, null,
                ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " ASC")) {
            int n = 0;
            if (c != null) {
                while (c.moveToNext() && n < 5000) {
                    String name = c.getString(0);
                    String num = c.getString(1);
                    if (name == null || num == null) continue;
                    JSObject o = new JSObject();
                    o.put("name", name);
                    o.put("phone", num.replaceAll("[^0-9+]", ""));
                    arr.put(o);
                    n++;
                }
            }
        } catch (Throwable e) {
            call.reject("Không đọc được danh bạ: " + e.getMessage());
            return;
        }
        JSObject res = new JSObject();
        res.put("contacts", arr);
        call.resolve(res);
    }
}
