"""Display the local graphical install wizard in a full-screen window."""

import sys

from PyQt5.QtCore import QUrl
from PyQt5.QtWebEngineWidgets import QWebEnginePage, QWebEngineView
from PyQt5.QtWidgets import QApplication


URL = QUrl("http://127.0.0.1:18761/wizard")


class LocalWizardPage(QWebEnginePage):
    def acceptNavigationRequest(self, url, navigation_type, is_main_frame):
        return is_main_frame and url == URL


def main():
    app = QApplication(sys.argv)
    window = QWebEngineView()
    window.setPage(LocalWizardPage(window))
    window.setWindowTitle("MeshCentral Persian Edition")
    window.load(URL)
    window.showFullScreen()
    return app.exec_()


if __name__ == "__main__":
    sys.exit(main())
