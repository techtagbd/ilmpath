# IlmPath Android অ্যাপ

IlmPath ওয়েবসাইটের (https://ilmpath.smdigital.dpdns.org) WebView wrapper অ্যাপ।
অ্যাপ খুললেই লাইভ সাইট লোড হয় — কোর্স, login, Premium সব ওয়েবসাইটের মতোই কাজ করে।

- Package: `org.smdigital.ilmpath`
- Version: `1.0.1` (versionCode 2)
- App icon: IlmPath মূল লোগো (নেভি-হলুদ গোল খোলা-বই), ওয়েবসাইটের লোগোর সঙ্গে একই

## Auto / force update

অ্যাপ চালু হলেই GitHub-এর সর্বশেষ release
(`https://api.github.com/repos/techtagbd/ilmpath/releases/latest`) check করে।
Release tag (`vX.Y.Z`) অ্যাপের version-এর চেয়ে নতুন হলে
"নতুন আপডেট এসেছে" screen আসে এবং আপডেট না নিলে অ্যাপ খোলে না।
Download বাটন সরাসরি release-এর APK ফাইলে যায়।
ইন্টারনেট না থাকলে check ব্যর্থ হয় এবং অ্যাপ স্বাভাবিকভাবে খোলে।

## নতুন version বের করার নিয়ম

1. `app/build.gradle`-এ `versionCode` +1 এবং `versionName` নতুন version করো
   (যেমন `1.0.1`)। MainActivity-র User-Agent-এর version-ও মিলিয়ে নাও।
2. Commit করে GitHub-এ push করো।
3. Actions tab → **Build IlmPath APK** → Run workflow → version `v1.0.1` দাও
   (অথবা `v1.0.1` tag push করো)।
4. Workflow APK build করে GitHub Release-এ attach করে দেবে।
   পুরনো অ্যাপ পরের বার খুললেই আপডেটের screen দেখাবে।

## Signing

APK একটি স্থায়ী sideload key দিয়ে sign করা (`release-keystore.p12.b64`,
workflow-তে decode হয়) যাতে নতুন APK পুরনোটার উপর ইনস্টল হয়।
এটি Play Store-এর key নয়; শুধু GitHub release থেকে সরাসরি ইনস্টলের জন্য।
