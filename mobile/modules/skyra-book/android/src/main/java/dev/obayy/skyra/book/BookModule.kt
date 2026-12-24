package dev.obayy.skyra.book

import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.Build
import android.os.ParcelFileDescriptor
import android.util.Base64
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.ByteArrayOutputStream
import java.io.File
import kotlin.math.max
import kotlin.math.roundToInt

class BookModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("SkyraBook")

    AsyncFunction("count") { uri: String -> reading(uri) { it.pageCount } }

    AsyncFunction("draw") { uri: String, numbers: List<Int>, side: Int, quality: Int ->
      reading(uri) { book -> numbers.map { number -> book.openPage(number - 1).use { jpeg(it, side, quality) } } }
    }

    AsyncFunction("texts") { uri: String, first: Int, last: Int ->
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) emptyList()
      else reading(uri) { book -> (first..last).map { number -> book.openPage(number - 1).use { page -> page.textContents.joinToString("\n") { it.text } } } }
    }
  }

  private fun <Result> reading(uri: String, work: (PdfRenderer) -> Result): Result =
    ParcelFileDescriptor.open(File(Uri.parse(uri).path!!), ParcelFileDescriptor.MODE_READ_ONLY).use { file -> PdfRenderer(file).use(work) }

  private fun jpeg(page: PdfRenderer.Page, side: Int, quality: Int): String {
    val scale = side.toFloat() / max(page.width, page.height)
    val picture = Bitmap.createBitmap(max(1, (page.width * scale).roundToInt()), max(1, (page.height * scale).roundToInt()), Bitmap.Config.ARGB_8888)
    picture.eraseColor(Color.WHITE)
    page.render(picture, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
    val bytes = ByteArrayOutputStream()
    picture.compress(Bitmap.CompressFormat.JPEG, quality, bytes)
    picture.recycle()
    return Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP)
  }
}
