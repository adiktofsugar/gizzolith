use std::fs;

use backend::{ContentFolder, ContentKey, Error, ImageCopies};
use tempfile::{TempDir, tempdir};

fn create_folder() -> (TempDir, ContentFolder) {
    let root = tempdir().unwrap();
    let content = ContentFolder::new(root.path().join("content"));
    (root, content)
}

fn key(guid: &str) -> ContentKey {
    ContentKey { feed_url: "https://a.example/feed".to_owned(), guid: guid.to_owned() }
}

#[test]
fn keeps_each_posts_files_apart_whatever_its_guid_looks_like() {
    let (_root, content) = create_folder();
    let escaping = key("../../outside");
    let long = key(&"long ".repeat(200));
    let bytes = [0, 255, 128];
    content.write(&escaping, "site.pdf", &bytes).unwrap();
    content.write(&long, "site.pdf", &[]).unwrap();

    assert_eq!(content.read(&escaping, "site.pdf").unwrap().unwrap(), bytes);
    assert_eq!(content.read(&long, "site.pdf").unwrap().unwrap(), b"");

    content.delete(&escaping, "site.pdf").unwrap();
    content.delete(&escaping, "site.pdf").unwrap();
    assert!(content.read(&escaping, "site.pdf").unwrap().is_none());
    assert!(content.read(&long, "site.pdf").unwrap().is_some());
}

/// With other names, content that's already saved couldn't be found.
#[test]
fn keeps_naming_folders_the_same_way() {
    let awkward = ContentKey {
        feed_url: "https://a.example/é?x=1&y=\"q\"".to_owned(),
        guid: "tab\t nl\n nul\u{1} del\u{7f} back\\slash / \u{2028} 😀 \u{8}\u{c}".to_owned(),
    };
    let cases = [
        (key("a"), "6cea88e2351f765eb5f6e8245861b9fc69ea2b8d395fca981d05c1c81fc0fe64"),
        (awkward, "892ced539fe37d8612c50ae7c37d74d57c20a69ddaebb2c5639958ab41be187c"),
    ];
    for (key, folder_name) in cases {
        let (root, content) = create_folder();
        content.write(&key, "feed.html", b"Hello").unwrap();
        assert!(root.path().join("content").join(folder_name).join("feed.html").exists());
    }
}

#[test]
fn replaces_a_file_and_leaves_nothing_else_behind() {
    let (root, content) = create_folder();
    content.write(&key("a"), "site.html", b"A long first version").unwrap();
    content.write(&key("a"), "site.html", b"Second").unwrap();
    assert_eq!(content.read(&key("a"), "site.html").unwrap().unwrap(), b"Second");

    let post_folder = fs::read_dir(root.path().join("content")).unwrap().next().unwrap().unwrap();
    assert_eq!(fs::read_dir(post_folder.path()).unwrap().count(), 1);
}

#[test]
fn refuses_a_content_file_with_any_other_name() {
    let (_root, content) = create_folder();
    let image = format!("image-{}", "0a".repeat(32));
    content.write(&key("a"), &image, &[1]).unwrap();
    for name in ["image-../../outside", &format!("{image}/.."), "other.html", ""] {
        let refused = content.read(&key("a"), name);
        assert!(matches!(refused, Err(Error::ContentFileName(_))), "{name}");
    }
}

#[test]
fn copies_only_images_and_deletes_the_copies_at_the_next_start() {
    let root = tempdir().unwrap();
    let folder = root.path().join("opened");
    let copies = ImageCopies::start_empty(folder.clone()).unwrap();
    let copy = copies.save("image/svg+xml;charset=utf-8", b"<svg/>").unwrap();
    assert_eq!(copy.extension().unwrap(), "svg");
    assert_eq!(fs::read(&copy).unwrap(), b"<svg/>");

    for media_type in ["text/html", "application/x-msdownload", "image/../../a.exe", ""] {
        assert!(matches!(copies.save(media_type, b"x"), Err(Error::NotAnImage(_))), "{media_type}");
    }

    ImageCopies::start_empty(folder).unwrap();
    assert!(!copy.exists());
}
