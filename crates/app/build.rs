fn main() {
    // Tauri wants this folder to be there, also for tests, which bring a page of their own.
    std::fs::create_dir_all("../../release/page").expect("the folder for the page can be made");
    tauri_build::build();
}
